import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pose, sub } from '../src/pose.js'
import { dancer } from '../src/model.js'
import { Round } from '../src/game.js'
const model = dancer(readFileSync('assets/head.bin').buffer)
assert.throws(() => dancer(new ArrayBuffer(12)), /Invalid head mesh/)
let maxX = 0,
  maxY = 0,
  minY = Infinity,
  frames = 0
function sample(r, time, home = false) {
  const p = pose(r, time, 0, home)
  for (const l of p.limbs) {
    for (const [a, b, length] of [
      ['shoulder', 'elbow', 31],
      ['elbow', 'wrist', 27],
      ['hip', 'knee', 42],
      ['knee', 'ankle', 41],
    ]) {
      const measured = Math.hypot(...sub(l[a], l[b]))
      assert(Math.abs(measured - length) < 1e-6, a + ' ' + measured)
    }
  }
  const { vertices } = model(p)
  let low = Infinity
  for (let i = 0; i < vertices.length; i += 9) {
    maxX = Math.max(maxX, Math.abs(vertices[i]))
    maxY = Math.max(maxY, vertices[i + 1] - 0.145 * vertices[i + 2])
    low = Math.min(low, vertices[i + 1])
    if (Math.abs(vertices[i]) >= (home ? 93 : 113))
      assert.fail('clipping x ' + vertices[i] + ' at ' + time)
  }
  minY = Math.min(low, minY)
  assert(low >= -0.0001, 'floor ' + low + ' at ' + time)
  if (p.root[1] === 10) assert(low <= 0.001)
  frames++
  return p
}
for (let i = 0; i < 12; i++) sample(null, i * 0.2, true)
for (const side of ['left', 'right'])
  for (const direction of [-1, 1]) {
    const lean = side === 'right' ? 1 : -1
    for (const speed of [0.6, 1.8, 3.6, 8, 14.4]) {
      const r = new Round({ speed, direction }, () => [side, 'upper'])
      for (let i = 0; i < 10; i++) {
        r.advance(i / 120)
        sample(r, r.time)
      }
      r.advance(1.2)
      const end = r.mark.deadline
      for (let i = 0; i <= 20; i++) {
        const t = 1.2 + ((end - 1.2) * i) / 20
        r.advance(t, i > 8 && i < 14 ? { action: 'boost' } : null)
        const p = sample(r, t)
        if (i > 1) assert(p.waist[0] * lean > 0)
      }
      r.advance(end)
      for (let i = 0; i <= 40; i++) {
        const p = sample(r, end + i / 40)
        if (i > 17) for (const l of p.limbs) assert.equal(l.wrist[1], 3)
      }
    }
  }
assert(maxY < 190)
console.log({ frames, maxX, maxY, minY })
