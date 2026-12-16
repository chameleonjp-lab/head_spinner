import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pose, sub, unit, dot, up, cross } from '../src/pose.js'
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

// The trouser legs share a curved seam from front to back. It must stay
// closed while the knees point in different directions, even under boost.
let seamFrames = 0
for (const direction of [-1, 1]) {
  const r = new Round({ speed: 2.4, direction }, () => ['left', 'upper'])
  r.drag = direction
  const states = [pose(null, 0, 0, true), pose(null, 0, direction)]
  for (let frame = 0; frame <= 108; frame++) {
    const time = frame / 30
    r.advance(time, frame === 15 ? { action: 'boost' } : null)
    states.push(pose(r, time))
  }
  for (const p of states) {
    const { vertices, ranges, printUV, gloss } = model(p)
    assert.equal(printUV.length, (vertices.length / 9) * 2)
    assert.equal(gloss.length, vertices.length / 9)
    for (let j = 11; j <= 25; j++) {
      const right = ranges.leg1[0] + j * 9
      const left = ranges['leg-1'][0] + ((54 - j) % 36) * 9
      for (let axis = 0; axis < 3; axis++) {
        assert(Math.abs(vertices[right + axis] - vertices[left + axis]) < 1e-4)
      }
    }
    seamFrames++
  }
}
console.log('Continuous trouser seam', seamFrames)

// A rear landing used to pull the centre seam into a sharp peak. Measure
// the silhouette along the camera's vertical axis in the folded pose.
const rear = new Round({ speed: 1.32, direction: 1 }, () => ['left', 'lower'])
rear.advance(3)
rear.turns = 2.5 - rear.speed * 0.145
for (const dt of [0.84, 0.9, 1]) {
  const { vertices: v } = model(pose(rear, rear.time + dt))
  let middle = -Infinity,
    left = -Infinity,
    right = -Infinity
  for (let i = 0; i < v.length; i += 9) {
    const x = v[i]
    const y = v[i + 1] - 0.145 * v[i + 2]
    if (Math.abs(x) < 1) middle = Math.max(middle, y)
    if (x > -6 && x < -3) left = Math.max(left, y)
    if (x > 3 && x < 6) right = Math.max(right, y)
  }
  assert(middle - Math.min(left, right) < 2, 'rear seam spike')
}

// The shadow proxy must index the same animated positions as the camera.
const geometry = model(pose(null, 0, 0, true))
assert(geometry.shadowIndices.length > 0 && geometry.shadowIndices.length % 3 === 0)
assert(geometry.shadowIndices.length < geometry.indices.length / 3)
assert(geometry.shadowIndices.every((i) => i < geometry.vertices.length / 9))
console.log(
  'Camera / shadow triangles',
  geometry.indices.length / 3,
  geometry.shadowIndices.length / 3,
)

// Screen slopes are dx/down, including the shader's depth term. The near
// forearm slopes out. The far wrist stays almost directly below its elbow.
const readyPose = pose(null, 0)
for (let i = 0; i <= 600; i++) {
  const p = pose(null, i / 60, Math.sin(i / 30))
  for (const [k, l] of p.limbs.entries()) {
    const [x, y, z] = sub(l.wrist, l.elbow)
    const down = -y + 0.145 * z
    const slope = x / down
    assert(down > 20)
    assert(k === 0 ? slope < -0.2 && slope > -0.36 : slope >= 0 && slope < 0.12)
    assert.deepEqual(l.wrist, readyPose.limbs[k].wrist)
    assert.deepEqual(l.fingers, readyPose.limbs[k].fingers)
    assert(l.sign * l.fingers[0] > 0.85)
    assert(Math.abs(Math.hypot(...sub(l.elbow, l.shoulder)) - 31) < 1e-6)
    assert(Math.abs(Math.hypot(x, y, z) - 27) < 1e-6)
  }
}

// Check actual mesh contact after changing poses on the same cached model.
for (const direction of [-1, 1]) {
  const r = new Round({ direction, speed: 6.3 })
  r.phase = 1.8
  r.drag = direction
  let previous = pose(null, r.phase, direction)
  for (let i = 0; i <= 170; i++) {
    r.advance(i / 1000)
    const p = pose(r, r.time)
    for (const [k, l] of p.limbs.entries()) {
      const step = Math.hypot(...sub(l.wrist, previous.limbs[k].wrist))
      // A 51 cm arm radius at 6.3 turns/s travels about 2 cm/ms.
      // Allow the lift, but catch a brief angular overshoot just after release.
      assert(i ? step < 2.3 : step === 0, 'wrist jump on lift')
    }
    previous = p
    if (i % 5) continue
    const { vertices, ranges } = model(p)
    for (const l of p.limbs) {
      const [a, b] = ranges['hand' + l.sign]
      function low(start, count) {
        let y = Infinity
        for (let j = start; j < start + count; j += 9) y = Math.min(y, vertices[j + 1])
        return y
      }
      assert(low(a, b - a) >= 0)
      // Three palm ovals, four 8x8 finger meshes and a thumb oval.
      const oval = 9 * 12 * 9
      const digit = 8 * 8 * 9
      // Test in the moving hand frame: the thumb must stay on the
      // anatomical side throughout release, even when spinning away.
      const thumb = vertices.subarray(b - oval, b - oval + 3)
      const across = unit(cross(up, l.fingers))
      assert(dot(sub(thumb, l.wrist), across) * l.sign > 4, 'thumb crossed palm')
      if (i) continue
      assert(low(a + oval, oval) > 0.2)
      for (let j = 0; j < 4; j++) {
        const base = a + 3 * oval + j * digit
        assert(low(base + digit / 2, digit / 2) < 1e-5)
        assert((vertices[base + digit - 9] - l.wrist[0]) * l.sign > 8)
      }
      // With the back of the hand up, the thumb rests behind the
      // wrist and the little finger fans toward the camera.
      assert(low(b - oval, oval) < 1e-5)
      assert(vertices[b - oval + 2] < l.wrist[2])
      assert(vertices[b - oval - 9 + 2] > l.wrist[2])
    }
  }
}
console.log('Ready forearms, support and both lifts OK')
