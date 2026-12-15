import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Round, swipe } from '../src/game.js'
import { pose, sub, dot } from '../src/pose.js'
import { dancer } from '../src/model.js'
const mesh = dancer(readFileSync('assets/head.bin').buffer)
// Approximate horizontal load proxy in cm, from segment midpoints.
// Head 8%, trunk 50%, and 21% on each side, including the foot.
function massX(p) {
  const mid = (a, b) => (a[0] + b[0]) / 2
  let sum = 0.08 * p.root[0] + 0.5 * mid(p.shoulders, p.waist)
  for (const l of p.limbs)
    sum +=
      0.03 * mid(l.shoulder, l.elbow) +
      0.02 * mid(l.elbow, l.wrist) +
      0.1 * mid(l.hip, l.knee) +
      0.05 * mid(l.knee, l.ankle) +
      0.01 * l.ankle[0]
  return sum
}
let wrong = 0,
  firstWrong = 0,
  lostBalance = 0,
  bothWrong = 0,
  drift = 0,
  stretch = 0,
  crossed = 0,
  cases = 0
for (const direction of [-1, 1])
  for (const side of [-1, 1])
    for (let dx = 50; dx <= 330; dx += 10) {
      const r = new Round(swipe({ width: 402, dx: direction * dx, dy: 0, duration: 0.2 }), () => [
        side < 0 ? 'left' : 'right',
        'lower',
      ])
      r.phase = 9
      r.advance(3)
      const sample = (at) => pose(r, r.time + at)
      const final = sample(0.411)
      const { vertices, ranges } = mesh(final)
      let supported = false
      for (const sign of [-1, 1]) {
        const [a, b] = ranges['hand' + sign]
        for (let i = a; i < b; i += 9)
          if (vertices[i + 1] < 0.05 && vertices[i] * side > 0) supported = true
      }
      if (!supported) wrong++
      if (final.limbs.every((l) => l.wrist[0] * side <= 0)) bothWrong++
      let first, previous
      for (let i = 0; i <= 120; i++) {
        const at = i / 120
        const p = sample(at)
        for (const [k, l] of p.limbs.entries()) {
          stretch = Math.max(
            stretch,
            Math.abs(Math.hypot(...sub(l.elbow, l.shoulder)) - 31),
            Math.abs(Math.hypot(...sub(l.wrist, l.elbow)) - 27),
          )
          if (at > 0.31 && l.sign * dot(sub(l.wrist, p.shoulders), p.chest.right) < 0) crossed++
          if (previous?.limbs[k].wrist[1] === 3)
            drift = Math.max(drift, Math.hypot(...sub(l.wrist, previous.limbs[k].wrist)))
        }
        if (!first && p.limbs.some((l) => l.wrist[1] === 3)) {
          first = p
          const contact = p.limbs.filter((l) => l.wrist[1] === 3)
          if (!contact.some((l) => l.wrist[0] * side > 0) || p.waist[0] * side <= 0) firstWrong++
        }
        if (first && at <= 0.41 && p.waist[0] * side <= 0) lostBalance++
        previous = p
      }
      assert(first)
      if (direction === -1 && side === -1 && dx === 210) {
        for (const at of [0, 0.3, 0.35, 0.38, 0.4, 0.411, 0.5, 0.65, 0.85, 1]) {
          const p = sample(at)
          console.log(
            at,
            +massX(p).toFixed(2),
            ...[p.root, p.shoulders, p.waist, ...p.limbs.map((l) => l.wrist)].map(([x, y]) => [
              +x.toFixed(2),
              +y.toFixed(2),
            ]),
          )
        }
      }
      cases++
    }
console.log({ cases, bothWrong, wrong, firstWrong, lostBalance, stretch, drift, crossed })
assert.equal(cases, 116)
assert.equal(wrong + bothWrong + firstWrong + lostBalance + crossed, 0)
assert(stretch < 1e-6 && drift < 1e-6)

// At 402 CSS px, measure visible lateral separation after otherwise identical hits.
const stage = { width: 402, height: 620 }
const responses = [0, 36].map((offset) => {
  const r = new Round({ speed: 2.4, direction: 1 }, () => ['right', 'lower'])
  r.advance(1.6, { action: 'tap', x: 96.48 + offset, y: 427.8 }, stage)
  return r
})
const gap = { waist: 0, wrist: 0, ankle: 0 }
for (let frame = 0; frame <= 40; frame++) {
  const t = 1.6 + frame / 120
  const [a, b] = responses.map((r) => pose(r.preview(t), t))
  for (const part of Object.keys(gap)) {
    const xs = (p) => (part === 'waist' ? [p.waist[0]] : p.limbs.map((l) => l[part][0]))
    gap[part] = Math.max(gap[part], ...xs(a).map((x, i) => (Math.abs(x - xs(b)[i]) * 402) / 226))
  }
  if (frame === 40) assert(Math.abs(b.lean) < 1e-8)
}
console.log('great/NICE max CSS px', gap)
assert(gap.wrist > 10 && gap.ankle > 8)
