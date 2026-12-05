// Node 24, Python with piper-tts==1.9.0 and onnx, FFmpeg on PATH.
// node scripts/render-lesson-audio.mjs /path/to/pl_PL-bass-high.onnx
// Voice: https://huggingface.co/rhasspy/piper-voices/tree/0e65c26a78e9a841beb05f417d0240aca74d38cb/pl/pl_PL/bass/high
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {films} from '../src/components/Docs/course/films/storyboards.ts';

if (!process.argv[2]) throw new Error('Provide the path to the Piper voice model');
const lines = Object.fromEntries(Object.entries(films).map(([id, scenes]) =>
  [id, scenes.map(scene => scene.caption.split(/(?<=[.!?])\s+/u))]));
execFileSync(process.env.PYTHON || 'python3', [
  fileURLToPath(new URL('./render_lesson_voice.py', import.meta.url)), process.argv[2],
  fileURLToPath(new URL('../src/components/Docs/course/films/audio/', import.meta.url)),
], {input: JSON.stringify(lines), stdio:['pipe','inherit','inherit']});
