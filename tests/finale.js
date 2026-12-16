import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tier } from '../src/result.js'
import { fanfare, renderCue } from '../src/fanfare.js'
import { victoryPose, finishPose } from '../src/choreography.js'
import { pose, sub, dot, unit } from '../src/pose.js'
import { dancer } from '../src/model.js'
import { begin } from '../src/services.js'
const mesh = dancer(readFileSync('assets/head.bin').buffer)
const sounds = new Set(),
  poses = new Set()
for (let n = 1; n <= 25; n++) {
  for (const delta of [-1, 0, 1]) {
    for (const score of [0, 78910])
      assert.equal(tier({ spins: n * 10 + delta, score, turns: 0 }), Math.max(1, n - (delta < 0)))
  }
  const pose = victoryPose(n)
  poses.add(JSON.stringify(pose.limbs.map((l) => [l.wrist, l.knee, l.ankle])))
  sounds.add(JSON.stringify(fanfare(n)))
  let samples
  renderCue(
    { createBuffer: (_, size) => ({ getChannelData: () => (samples = new Float32Array(size)) }) },
    n,
  )
  assert(samples.some((x) => x > 0.2) && samples.every((x) => Math.abs(x) < 0.8))
  const { vertices } = mesh(pose)
  assert(vertices.every(Number.isFinite))
  let lowest = Infinity
  for (let k = 1; k < vertices.length; k += 9) lowest = Math.min(lowest, vertices[k])
  assert(Math.abs(lowest) < 0.05, 'floor tier ' + n + ' ' + lowest)
}
assert.equal(sounds.size, 25)
assert.equal(poses.size, 25)
assert.equal(tier({ spins: 0 }), 1)
assert.equal(tier({ spins: 400 }), 25)
const counter = []
for (const name of ['', 'Kai']) begin(name, null, (...data) => counter.push(data))
assert.notEqual(counter[0][0], counter[1][0])
for (const [id, time] of counter) {
  assert.match(id, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/)
  assert(Number.isSafeInteger(time))
}
for (const home of [true, false]) {
  const angles = []
  for (let i = 0; i <= 600; i++) {
    const p = pose(null, i / 60, 0, home)
    for (const [k, l] of p.limbs.entries()) {
      const a = unit(sub(l.shoulder, l.elbow)),
        b = unit(sub(l.wrist, l.elbow))
      angles.push(180 - (Math.acos(dot(a, b)) * 180) / Math.PI)
      assert.deepEqual(l.wrist, pose(null, 0, 1, home).limbs[k].wrist)
      assert.equal(l.fingers[1], 0)
    }
  }
  console.log('elbow flexion', home ? 'home' : 'swipe', Math.min(...angles), Math.max(...angles))
}
for (const spins of [12, 70, 110, 175, 251, 400]) {
  const land = pose({ end: {}, time: 4, turns: 0.13, speed: 0 }, 5)
  for (let i = 0; i <= 120; i++) {
    const p = finishPose(land, 1 + i / 30, spins, false)
    const { vertices: v } = mesh(p)
    let low = Infinity
    for (let j = 0; j < v.length; j += 9) {
      low = Math.min(low, v[j + 1])
      assert(
        Math.abs(v[j]) <
          113 / (1 - 0.24 * Math.min(1, i / 30) - 0.12 * Math.min(1, Math.max(0, i / 30 - 2.65))),
      )
    }
    assert(Math.abs(low) < 0.002, [spins, i, low].join(' '))
  }
}
console.log('25 tiers, finale contact, starts PASS')
