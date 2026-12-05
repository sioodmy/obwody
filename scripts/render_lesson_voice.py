"""Generate narration and word onsets from one Piper inference per sentence."""
from difflib import SequenceMatcher
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import subprocess
import sys
import wave

from piper_tts import PiperVoice
from piper_tts.config import SynthesisConfig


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


def render_line(voice, text, opening):
    question = text.endswith('?')
    pace = 0.87 if question else 0.90 if opening else 0.96 if len(text.split()) < 7 else 0.92
    config = SynthesisConfig(length_scale=pace, noise_scale=0.66, noise_w_scale=0.78, volume=0.9)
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
    pause = 0.25 if question else 0.13
    pcm.extend(bytes(2 * round(voice.config.sample_rate * pause)))
    return pcm, starts


def main():
    voice = PiperVoice.load(sys.argv[1], include_alignments=True)
    rate = voice.config.sample_rate
    dest = Path(sys.argv[2])
    ends = {}
    onsets = {}
    # Only replace the existing set when all tracks and their cues are ready.
    with TemporaryDirectory(dir=dest.parent) as tmp:
        stage = Path(tmp)
        for key, scenes in json.load(sys.stdin).items():
            ends[key], onsets[key] = [], []
            with wave.open(str(stage/'narration.wav'), 'wb') as wav:
                wav.setparams((1, 2, rate, 0, 'NONE', ''))
                for lines in scenes:
                    end_row, word_row = [], []
                    for i, text in enumerate(lines):
                        pcm, starts = render_line(voice, text, i == 0)
                        start = wav.getnframes()
                        word_row.append([round(1000*(start+n)/rate) for n in starts])
                        wav.writeframes(pcm)
                        end_row.append(round(wav.getnframes()/rate, 3))
                    ends[key].append(end_row)
                    onsets[key].append(word_row)
            subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(stage/'narration.wav'),
                            '-af','highpass=f=65,equalizer=f=2600:t=q:w=1:g=1.5','-b:a','56k',
                            str(stage/(key+'.mp3'))],check=True)
            print(key, end_row[-1], flush=True)
        for name, data in [('timings',ends), ('words',onsets)]:
            (stage/(name+'.json')).write_text(json.dumps(data, separators=(',', ':'))+'\n')
        for file in stage.iterdir():
            if file.suffix != '.wav':
                file.replace(dest/file.name)


if __name__ == '__main__':
    main()
