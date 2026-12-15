import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Round, swipe, curve, grade, center } from '../src/game.js'
const cases = JSON.parse(readFileSync(new URL('../docs/acceptance-cases.json', import.meta.url)))
function match(actual, expected, key = '') {
  if (typeof expected === 'object') {
    for (const k in expected) match(actual[k], expected[k], k)
  } else if (
    typeof expected === 'number' &&
    !['direction', 'score', 'great', 'bad', 'NICE'].includes(key)
  ) {
    assert.ok(
      Math.abs(actual - expected) <= cases.absoluteToleranceForComputedValues,
      key + ' ' + actual + ' vs ' + expected,
    )
  } else assert.equal(actual, expected)
}
for (const c of cases.swipes) match(swipe(c), c.expect)
for (const direction of [-1, 1])
  for (const c of cases.motion)
    for (const hz of [30, 60, 120]) {
      const events = [...c.boostAt]
      for (let i = 1; i / hz < c.until; i++) events.push(i / hz)
      const m = new Round({ speed: c.initialSpeed, direction })
      m.next = Infinity
      for (const t of new Set(events.sort((a, b) => a - b)))
        m.advance(t, c.boostAt.includes(t) ? { action: 'boost' } : null)
      m.advance(c.until)
      match(m, c.expect)
    }
for (const c of cases.curve) match(curve(c.speed), c.expect)
for (const c of cases.radius) match(grade(curve(c.speed), c.distance), c.expect)
const { stage, choices, inputs, expect } = cases.round
for (const c of cases.deadline) {
  const r = new Round({ speed: 1.8, direction: 1 }, () => choices[0])
  r.next = 0
  r.advance(0)
  r.mark.window = r.mark.deadline = c.window
  for (const a of c.attempts)
    r.advance(
      a.offset,
      { action: 'tap', x: { inner: 96, outer: 140, outside: 200 }[a.hit], y: 345 },
      stage,
    )
  if (r.mark) r.advance(2)
  match({ outcome: r.end ? 'ended' : r.judgment.word, bad: r.counts.bad, closedAt: r.time }, c.expect)
}
for (const direction of [1, -1]) {
  let i = 0
  const r = new Round({ ...swipe({ ...stage, ...cases.round.swipe }), direction }, () => choices[i++])
  for (const input of inputs) {
    r.advance(input.at, input, stage)
    if (input.at === 1.4)
      match(
        { ...r.mark, ...center(r.mark, stage), remainingAfterMiss: r.mark.deadline - r.time },
        expect.first,
      )
  }
  r.advance(3.5)
  match({ ...r.mark, ...center(r.mark, stage) }, expect.second)
  r.advance(10)
  const { first, second, ...end } = expect
  match({ ...r.end, endAt: r.time, turns: r.turns }, end)
}
for (const degrees of [359, 360, 719, 720]) {
  const r = new Round({ speed: 1.8, direction: 1 })
  const end = Math.expm1(0.07 * degrees / 360) / (0.07 * r.speed)
  r.next = 0
  r.advance(0)
  r.mark.deadline = end
  r.advance(end, { action: 'boost' })
  const speed = r.speed
  r.advance(20, { action: 'boost' })
  assert.equal(r.end.spins, Math.floor(degrees / 360))
  assert.equal(r.speed, speed)
  assert.equal(r.boosts.length, 0)
}
console.log('33 acceptance cases + reverse play and turn boundaries OK')

// Run the same round with speculative redraws interleaved between contacts.
for (const direction of [-1, 1])
  for (const hz of [30, 60, 120]) {
    let i = 0
    const r = new Round({ ...swipe({ ...stage, ...cases.round.swipe }), direction }, () => choices[i++])
    let frame = 0
    for (const input of inputs) {
      while (frame / hz < input.at) r.preview(frame++ / hz)
      r.advance(input.at, input, stage)
    }
    const projected = r.preview(10)
    const { first, second, ...end } = expect
    match({ ...projected.end, endAt: projected.time, turns: projected.turns }, end)
    assert.equal(i, 2)
    assert.equal(r.end, null)
  }
