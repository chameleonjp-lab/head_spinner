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
assert.equal(r.spins, 1)
assert.equal(r.score, 116)
assert(rate > 0.9 * r.speed && rate <= r.speed && arc < 0.3)
assert.equal(miss.mark.deadline, deadline - window / 2)
assert(miss.end && Math.abs(p.lean) <= Math.PI / 10 && left >= 0)

// Bounds in world cm from the vertex shader. Since pixels/cm is the smaller
// of width/226 and height/219, these bounds cover every arena aspect ratio.
let frames = 0,
  minMargin = Infinity,
  low = Infinity
for (const direction of [-1, 1])
  for (const side of ['left', 'right'])
    for (const height of ['lower', 'upper'])
      for (const phase of [0, 9, 13.7])
        for (const mode of ['timeout', 'early', 'late', 'rapid']) {
          const speed = mode === 'timeout' ? 0.86 : mode === 'late' ? miss.speed + 0.1 : 2.4
          const game = new Round({ speed, direction }, () => [side, height])
          game.phase = phase
          game.advance(1.2)
          if (mode === 'rapid')
            for (let i = 0; i < 15; i++) game.advance(1.24 + i * 0.045, { action: 'boost' })
          const until = game.mark.deadline
          const prior = mode === 'late' ? game.preview(until - 0.02 - 1 / 60) : null
          if (mode === 'early' || mode === 'late')
            game.advance(
              mode === 'early' ? 1.21 : until - 0.02,
              { action: 'tap', x: 201, y: 335 },
              stage,
            )
          const end = game.end?.at ?? game.mark.deadline
          const approaching = prior ?? game.preview(end - 1 / 60)
          if (!game.end) game.advance(end)
          let last = null,
            rate = game.speed
          for (let i = -1; i <= 60; i++) {
            const t = end + i / 60
            const p = pose(i < 0 ? approaching : game, t)
            const { vertices: v, ranges } = mesh(p)
            const floor = (key) => {
              let y = Infinity
              const [a, b] = ranges[key]
              for (let k = a + 1; k < b; k += 9) y = Math.min(y, v[k])
              return y
            }
            for (let j = 0; j < v.length; j += 9) {
              const y = v[j + 1] - 0.145 * v[j + 2]
              low = Math.min(low, v[j + 1])
              minMargin = Math.min(minMargin, 113 - Math.abs(v[j]), 219 * 0.88 - y, y + 219 * 0.12)
            }
            if (i > 0) {
              const current = ((p.yaw - last.yaw) * direction * 60) / (2 * Math.PI)
              assert(current >= -1e-8 && current <= rate + 1e-8)
              rate = current
            }
            if (i <= 24) assert(Math.abs(floor('cap')) < 0.001)
            if (i >= 25)
              for (const [index, l] of p.limbs.entries()) {
                assert(Math.abs(floor('hand' + l.sign)) < 0.001)
                if (i > 25) assert.deepEqual(l.wrist, last.limbs[index].wrist)
              }
            if (i === 60) for (const sign of [-1, 1]) assert(Math.abs(floor('shoe' + sign)) < 0.002)
            last = p
            frames++
          }
        }
console.log({ frames, minMargin, low })
assert(low >= -1e-4 && minMargin > 0)
