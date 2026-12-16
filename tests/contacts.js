import assert from 'node:assert/strict'
import { Contacts, Round, center } from '../src/game.js'
const stage = { width: 402, height: 620 }
const boost = { action: 'boost' }
for (const dt of [0, 0.001, 0.02, -0.001, -0.08]) {
  const rows = []
  for (const reverse of [false, true]) {
    const base = new Round({ speed: 2.4, direction: 1 }, () => ['left', 'lower'])
    base.advance(1.2)
    const tap = { action: 'tap', ...center(base.mark, stage) }
    const timeline = new Contacts(base)
    const events = [
      [1.36, tap],
      [1.36 + dt, boost],
    ]
    let r = base
    for (const [t, input] of reverse ? events.reverse() : events)
      r = timeline.apply(r, t, input, stage)
    assert.equal(r.judgment.points, 282)
    assert.equal(r.boosts.length, 1)
    const second = r.preview(3)
    if (!dt) {
      assert(Math.abs(r.next - 2.8034112355586913) < 1e-10)
      assert(Math.abs(second.mark.deadline - 3.7400557493115842) < 1e-10)
    }
    rows.push([r.next, r.speed, r.score, r.counts, second.mark])
  }
  assert.deepEqual(...rows)
}
