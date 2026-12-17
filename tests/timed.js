import assert from 'node:assert/strict'
import { Round, center, curve, tapPoints } from '../src/game.js'
import { existsSync } from 'node:fs'

for (const name of ['east-side', 'west-side', 'block-party', 'old-school-hip-hop'])
  assert(existsSync(new URL('../assets/bgm/' + name + '.mp3', import.meta.url)))

const stage = { width: 402, height: 635 }
const launch = (speed = 2.4) => new Round({ speed, direction: 1 }, () => ['right', 'lower'])
const m = { at: 3, deadline: 4, outerRadius: 40, window: 1 }
assert.equal(tapPoints(m, 0, 3), 300)
assert.equal(tapPoints(m, 10, 3.5), 213)
assert.equal(tapPoints(m, 40, 3.5), 100)
assert.equal(tapPoints(m, 0, 4), 0)
assert.equal(tapPoints(m, 40.1, 3), 0)
for (let i = 7; i <= 120; i++) {
  const a = curve((i - 1) / 10),
    b = curve(i / 10)
  assert(a.greatGap > b.greatGap && a.niceGap > b.niceGap)
}

function hit(delay, off) {
  const r = launch()
  r.advance(1.2)
  const { x, y } = center(r.mark, stage)
  const at = r.time + delay
  const before = r.preview(at)
  r.advance(at, { action: 'tap', x: x + off, y }, stage)
  assert.equal(r.score - before.score, r.judgment.points)
  return r.judgment.points
}
assert(hit(0.1, 0) > hit(0.1, 15))
assert(hit(0.1, 15) > hit(0.1, 38))
assert(hit(0.1, 0) > hit(0.6, 0))
assert.equal(hit(0.1, 78), 0)

const slow = launch(1),
  fast = launch(4)
slow.advance(1.1)
fast.advance(0.28)
assert.equal(slow.spins, 1)
assert.equal(fast.spins, 1)
assert(fast.score > slow.score)

// A timer cut-off with and without an active target must never issue a miss.
for (const next of [19.8, 20, 21]) {
  const r = launch()
  r.next = next
  r.advance(20, { action: 'boost' })
  assert.equal(r.end.reason, 'time')
  assert.equal(r.end.at, 20)
  assert.equal(r.end.bad, 0)
  assert.equal(r.boosts.length, 0)
  const frozen = JSON.stringify(r)
  r.advance(25, { action: 'tap', x: 50, y: 80 }, stage)
  assert.equal(JSON.stringify(r), frozen)
}
for (const spins of [99, 199, 299]) {
  const r = launch(1)
  r.next = Infinity
  r.time = 19.9
  r.spins = spins
  r.turns = spins + 1 - Math.log1p(0.007) / 0.07
  const projected = r.preview(20.5)
  assert.equal(projected.limit, 25)
  assert.equal(r.limit, 20)
  assert.equal(projected.end, null)
  r.advance(28)
  assert.equal(r.end.at, 25)
  assert(Math.abs(r.bonusAt - 20) < 1e-8)
  assert.equal(r.limit, 25)
}
const late = launch(1)
late.next = Infinity
late.time = 19.9
late.spins = 99
late.turns = 99.9
late.advance(21)
assert.equal(late.end.at, 20)
assert.equal(late.spins, 99)

// Replay identical events with different frame rates through the first extension.
function play(fps) {
  const r = launch()
  let last = -100
  for (let i = 0; i < 3600 && !r.end; i++) {
    const t = i / 120
    if (i % (120 / fps) === 0) r.advance(t)
    if (i % 6) continue
    r.advance(t)
    if (r.mark) {
      if (t - r.mark.at >= 0.21) {
        r.advance(t, { action: 'tap', ...center(r.mark, stage) }, stage)
        last = i
      }
    } else if (i - last >= 24) {
      r.advance(t, { action: 'boost' })
      last = i
    }
  }
  return r.end
}
const reference = play(30)
assert.equal(reference.at, 25)
assert.equal(reference.reason, 'time')
assert(reference.spins >= 100)
for (const fps of [60, 120]) assert.deepEqual(play(fps), reference)
console.log('Timed scoring, center, timing, late input, extension, frame rates OK', reference)

// Supplemental boundary states. deadline.cjs reaches the first bonus by UI
// alone. Here we isolate the comparable hundredths and a competing fall.
for (const spins of [99, 199, 299]) {
  const limit = 20 + 5 * Math.floor(spins / 100)
  for (const delta of [-1, 0, 1]) {
    for (const fall of [-1, 0, 1]) {
      const r = launch(1)
      r.limit = limit
      r.time = limit - 0.1
      r.spins = spins
      r.turns = spins + 1 - Math.log1p(0.07 * (0.1 + delta / 1000)) / 0.07
      r.mark = { ...curve(1), side: 1, lower: false, at: limit - 1,
        deadline: limit + fall / 1000, misses: 0 }
      const bonus = delta <= Math.min(fall, 0)
      const result = r.preview(limit + 0.002)
      assert.equal(result.limit, limit + (bonus ? 5 : 0))
      assert.equal(result.spins, spins + Number(bonus))
      assert.equal(result.end.reason, bonus || fall < 0 ? 'fall' : 'time')
      assert.equal(result.end.bad, +(result.end.reason === 'fall'))
      assert.equal(r.end, null)
      for (const offset of [-1, 0, 1]) {
        const t = Math.min(limit, r.mark.deadline) + offset / 1000
        const input = r.copy()
        input.advance(t, { action: 'tap', ...center(r.mark, stage) }, stage)
        assert.equal(input.counts.great, +(t < r.mark.deadline && (t < limit || bonus)))
      }
    }
  }
}
console.log('99/199/299: crossing, circle, time and input boundaries ±1 ms PASS')
