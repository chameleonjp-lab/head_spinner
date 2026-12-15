import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Round, swipe } from '../src/game.js'
import { pose } from '../src/pose.js'
import { dancer } from '../src/model.js'
const mesh = dancer(readFileSync('assets/head.bin').buffer)
const r = new Round({ speed: 0.86, direction: -1 }, () => ['right', 'upper'])
r.advance(3)
const spin = (t) => pose(r, r.time + t).yaw / (2 * Math.PI)
const rate = (spin(0) - spin(1 / 60)) * 60
const arc = spin(0) - spin(1)
const stage = { width: 402, height: 670 }
const miss = new Round(swipe({ ...stage, dx: -50, dy: 0, duration: 0.7 }), () => ['left', 'upper'])
miss.phase = 9
miss.advance(1.2)
const { deadline, window } = miss.mark
miss.advance(deadline - 0.02, { action: 'tap', x: 201, y: 335 }, stage)
const p = pose(miss, miss.time + 5 / 60)
const { vertices } = mesh(p)
let left = Infinity
for (let i = 0; i < vertices.length; i += 9) left = Math.min(left, 201 + (vertices[i] * 402) / 226)
console.log({ rate, arc, previous: r.speed, score: r.score, left, tilt: (p.lean * 180) / Math.PI })
assert.equal(r.score, 1)
assert(rate > 0.9 * r.speed && rate <= r.speed && arc < 0.3)
assert.equal(miss.mark.deadline, deadline - window / 2)
assert(miss.end && Math.abs(p.lean) <= Math.PI / 10 && left >= 0)
