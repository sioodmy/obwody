"""Generate narration and word onsets from one Piper inference per sentence."""
from concurrent.futures import ProcessPoolExecutor, as_completed
from difflib import SequenceMatcher
import json
import multiprocessing
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import wave

import onnxruntime as ort
from piper_tts import PiperVoice
from piper_tts.config import SynthesisConfig

_WORKER_VOICE = None


def load_voice(model_path, threads):
    so = ort.SessionOptions()
    so.intra_op_num_threads = threads
    so.inter_op_num_threads = 1
    orig = ort.InferenceSession

    def _patched(*args, **kwargs):
        kwargs['sess_options'] = so
        return orig(*args, **kwargs)

    ort.InferenceSession = _patched
    try:
        return PiperVoice.load(model_path, include_alignments=True)
    finally:
        ort.InferenceSession = orig


def phonetic_words(voice, words, phones):
    # Polish prepositions sometimes share a phonological word with what follows.
    # Align the standalone pronunciations to the sentence's actual phonemes.
    reference = []
    boundaries = []
    for word in words:
        boundaries.append(len(reference))
        reference.extend(p for chunk in voice.phonemize(word) for p in chunk if p.isalpha())

    actual = [(p, sample) for p, sample in phones if p.isalpha()]
    matcher = SequenceMatcher(None, reference, [p for p, _ in actual], autojunk=False)
    mapping = {}
    for _, i, j, a, b in matcher.get_opcodes():
        for k in range(i, j):
            mapping[k] = min(len(actual)-1, a + (k-i)*(b-a)//(j-i))
    return [actual[mapping[start]][1] for start in boundaries]


def render_line(voice, text, opening, scene_end, film_end):
    question = text.endswith('?')
    exclamation = text.endswith('!')
    pace = 1.00 if question else 1.06 if len(text.split()) < 7 else 1.04 if opening else 1.03
    config = SynthesisConfig(length_scale=pace, noise_scale=0.62, noise_w_scale=0.75, volume=0.92)
    samples = 0
    pcm = bytearray()
    starts = []
    phones = []
    for chunk in voice.synthesize(text, syn_config=config, include_alignments=True):
        if not chunk.phoneme_alignments:
            raise ValueError('This model has no phoneme duration output')
        local = 0
        at_start = True
        for item in chunk.phoneme_alignments:
            p = item.phoneme
            position = samples + local
            if p == ' ':
                at_start = True
            elif p not in ('^', '$'):
                phones.append((p, position))
                if at_start and (p.isalpha() or p in 'ˈˌ'):
                    starts.append(position)
                    at_start = False
            local += int(item.num_samples)
        pcm.extend(chunk.audio_int16_bytes)
        samples += len(chunk.audio_float_array)

    if len(starts) != len(text.split()):
        starts = phonetic_words(voice, text.split(), phones)
    if len(set(starts)) != len(text.split()) or starts != sorted(starts):
        raise ValueError(f'Could not align: {text}')

    base_pause = 0.75 if question else 0.55 if exclamation else 0.50 if len(text.split()) >= 13 else 0.42
    if scene_end and not film_end:
        pause = base_pause + 0.50
    elif film_end:
        pause = max(base_pause, 0.60)
    else:
        pause = base_pause
    pcm.extend(bytes(2 * round(voice.config.sample_rate * pause)))
    return pcm, starts


def render_track(voice, stage, key, scenes):
    rate = voice.config.sample_rate
    wav_path = stage / f'{key}.wav'
    mp3_path = stage / f'{key}.mp3'
    end_rows, word_rows = [], []
    with wave.open(str(wav_path), 'wb') as wav:
        wav.setparams((1, 2, rate, 0, 'NONE', ''))
        # Brief lead-in breath so the first frame settles before speech starts.
        wav.writeframes(bytes(2 * round(rate * 0.30)))
        for s_idx, lines in enumerate(scenes):
            end_row, word_row = [], []
            for l_idx, text in enumerate(lines):
                scene_end = l_idx == len(lines) - 1
                film_end = scene_end and s_idx == len(scenes) - 1
                pcm, starts = render_line(voice, text, l_idx == 0, scene_end, film_end)
                start = wav.getnframes()
                word_row.append([round(1000 * (start + n) / rate) for n in starts])
                wav.writeframes(pcm)
                end_row.append(round(wav.getnframes() / rate, 3))
            end_rows.append(end_row)
            word_rows.append(word_row)
    subprocess.run([
        'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(wav_path),
        '-af', 'highpass=f=65,equalizer=f=2600:t=q:w=1:g=1.5', '-b:a', '56k',
        str(mp3_path),
    ], check=True)
    wav_path.unlink(missing_ok=True)
    return key, end_rows, word_rows


def _init_worker(model_path, threads):
    global _WORKER_VOICE
    _WORKER_VOICE = load_voice(model_path, threads)


def _worker_task(item):
    key, scenes, stage_str = item
    return render_track(_WORKER_VOICE, Path(stage_str), key, scenes)


def main():
    model_path = sys.argv[1]
    dest = Path(sys.argv[2])
    payload = json.load(sys.stdin)
    items = list(payload.items())
    default_workers = min(4, os.cpu_count() or 1) if len(items) > 1 else 1
    workers = max(1, int(os.environ.get('PIPER_WORKERS', default_workers)))
    default_threads = max(1, (os.cpu_count() or 1) // workers)
    threads = max(1, int(os.environ.get('PIPER_THREADS', default_threads)))

    results = {}
    # Only replace the existing set when all tracks and their cues are ready.
    with TemporaryDirectory(dir=dest.parent) as tmp:
        stage = Path(tmp)
        if workers == 1 or len(items) <= 1:
            voice = load_voice(model_path, threads)
            for key, scenes in items:
                k, end_rows, word_rows = render_track(voice, stage, key, scenes)
                results[k] = (end_rows, word_rows)
                print(f'[{len(results)}/{len(items)}] {k} {end_rows[-1][-1]}', flush=True)
        else:
            ctx = multiprocessing.get_context('spawn')
            with ProcessPoolExecutor(max_workers=workers, mp_context=ctx, initializer=_init_worker, initargs=(model_path, threads)) as pool:
                futures = [pool.submit(_worker_task, (key, scenes, str(stage))) for key, scenes in items]
                for future in as_completed(futures):
                    k, end_rows, word_rows = future.result()
                    results[k] = (end_rows, word_rows)
                    print(f'[{len(results)}/{len(items)}] {k} {end_rows[-1][-1]}', flush=True)

        ends = {key: results[key][0] for key, _ in items}
        onsets = {key: results[key][1] for key, _ in items}
        for name, data in [('timings', ends), ('words', onsets)]:
            (stage / (name + '.json')).write_text(json.dumps(data, separators=(',', ':')) + '\n')
        for file in stage.iterdir():
            if file.suffix != '.wav':
                file.replace(dest / file.name)


if __name__ == '__main__':
    main()
