// node tools/listen.mjs | ffmpeg -f f32le -ar 24000 -ac 1 -i - -b:a 96k docs/finale/cues.mp3
import { renderCue } from '../src/fanfare.js'
let samples
const ctx = {
  createBuffer: (_, size) => ({ getChannelData: () => (samples = new Float32Array(size)) }),
}
let seconds = 0
for (let i = 1; i <= 25; i++) {
  renderCue(ctx, i)
  console.error(i, seconds.toFixed(2))
  process.stdout.write(Buffer.from(samples.buffer))
  process.stdout.write(Buffer.alloc(24000 * 4 * 0.45))
  seconds += samples.length / 24000 + 0.45
}
