import assert from 'node:assert/strict'
import { swipe } from '../src/game.js'
import { languages } from '../src/i18n.js'
import { shareText } from '../src/services.js'

for (const direction of [-1, 1]) {
  const speeds = [0.55, 0.2, 0.1, 0.07, 0.05].map((duration) => {
    const launch = swipe({ width: 400, dx: 188 * direction, dy: 0, duration })
    assert.equal(launch.direction, direction)
    return launch.speed
  })
  console.log(direction, speeds)
  assert(speeds.every((s, i) => !i || s > speeds[i - 1]))
}
assert.equal(languages.ja.lab, 'その他のゲーム')
for (const labels of Object.values(languages)) {
  const text = shareText(labels, { spins: 103, score: 26285 })
  assert(text.indexOf('103') < text.indexOf('26285'))
}
import { candidates } from '../src/cheer.js'
import { venueIndex } from '../src/venue.js'
for (const lang of Object.keys(languages)) {
  const lines = new Set()
  for (let n = 30; n <= 450; n += 30) {
    const choices = candidates(n, lang)
    assert.equal(new Set(choices).size, 10)
    assert(choices.every((line) => line && !/[#@+]/.test(line)))
    if (n <= 390) for (const s of choices) lines.add(s)
  }
  assert.equal(lines.size, 130)
}
for (let i = 0; i <= 500; i++) assert.equal(venueIndex(i), Math.min(8, Math.floor(i / 50)))

// A stalled frame may cross multiple milestones. Keep every scoring event,
// publish only the latest visual event. A preview must never commit it.
import { Round, center } from '../src/game.js'
const r = new Round({ speed: 300, direction: 1 })
r.next = Infinity
r.spins = r.turns = 290
const view = r.preview(0.6)
assert.equal(r.spins, 290)
assert.equal(view.limit, 25)
assert(view.spins > 320)
assert(view.milestoneAt > view.cheerAt && view.cheerAt === view.bonusAt)
for (let i = 1; i <= 60; i++) r.advance(i / 100)
assert.equal(r.score, view.score)
for (const side of ['left', 'right'])
  for (const height of ['lower', 'upper']) {
    for (const [distance, word] of [
      [24, 'great'],
      [24.01, 'NICE'],
      [40, 'NICE'],
      [40.01, 'bad'],
    ]) {
      const stage = { width: 400, height: 600 }
      const m = new Round({ speed: 10, direction: 1 }, () => [side, height])
      m.advance(1.2)
      const { x, y } = center(m.mark, stage)
      m.advance(1.21, { action: 'tap', x: x + distance, y }, stage)
      assert.equal(m.judgment.word, word)
      if (word === 'great') {
        assert.deepEqual(center(m.judgment.target, stage), { x, y })
        assert.deepEqual(center(m.judgment.target, { width: 320, height: 500 }), {
          x: side === 'left' ? 243.2 : 76.8,
          y: height === 'lower' ? 345 : 165,
        })
      } else assert.equal(m.judgment.target, undefined)
    }
  }
