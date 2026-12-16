import { add, sub, mix, scale, unit, dot, smooth, up, axes, pitchFrame, jointAt } from './pose.js'

const { sin, cos, PI } = Math
const down = [0, -1, 0]
const length = (v) => Math.hypot(...v)
const offset = (o, frame, x, y, z) => add(add(add(o, frame.right, x), up, y), frame.front, z)

// Coordinates in the horizontal plane of the final heading. Pitch runs
// from crown support (0) through the forward fold to standing (PI).
function skeleton(waist, heading, pitch, roll, glance = 0) {
  const base = pitchFrame(heading, pitch)
  const chest = {
    axis: add(scale(base.axis, cos(roll)), heading.right, sin(roll)),
    right: add(scale(heading.right, cos(roll)), base.axis, -sin(roll)),
    front: base.front,
  }
  const head = pitchFrame(chest, glance)
  const shoulders = add(waist, chest.axis, -52)
  const root = add(shoulders, head.axis, -22)
  const limbs = [-1, 1].map((sign) => ({
    sign,
    shoulder: add(shoulders, chest.right, 18 * sign),
    hip: add(waist, heading.right, 9 * sign),
  }))
  return { root, head, chest, hips: chest, shoulders, waist, limbs, freeHead: 1 }
}
function within(a, b, max) {
  const d = sub(b, a)
  return length(d) > max ? add(a, unit(d), max) : b
}
function arm(l, target, pole, fingers) {
  l.wrist = within(l.shoulder, target, 57.98)
  l.elbow = jointAt(l.shoulder, l.wrist, pole)
  l.fingers = fingers ?? unit(add(sub(l.wrist, l.elbow), [0, 0, 1], 3))
}
function leg(l, target, pole, toe, grounded = true) {
  l.ankle = within(l.hip, target, 82.98)
  l.knee = jointAt(l.hip, l.ankle, pole, 42, 41)
  l.shin = grounded ? down : unit(sub(l.ankle, l.knee))
  l.toe = grounded ? toe : unit(add(toe, l.shin, -dot(toe, l.shin)))
}

// Feet pivot from the tips to the soles before standing. Transfer the
// original joint planes gradually so neither knee snaps at the handoff.
export function finishPose(land, seconds, spins, reduced) {
  const t = seconds - 1
  if (t <= 0) return land
  const h = axes(land.yaw, 0)
  const at = (x, y, z) => offset([0, 0, 0], h, x, y, z)
  const rise = smooth((t - 0.22) / 0.86)
  const shift = smooth(t / 0.48)
  const load = smooth(t / 0.32)
  const strength = 1 - Math.exp(-spins / 155)
  const sway = (0.055 + 0.36 * strength) * (reduced ? 0.38 : 1)
  const wave = (delay) =>
    sin((t - 1 - delay) * 5.35) * smooth((t - 0.9) / 0.52) * (1 - smooth((t - 3.1) / 0.86))
  const step = (sign, start) => (spins >= (sign > 0 ? 50 : 100) ? smooth((t - start) / 0.43) : 0)
  const stride = (7 + 15 * strength) * (reduced ? 0.55 : 1)
  const a = step(1, 1.25),
    b = step(-1, 2.14)
  const sit = spins >= 150 ? smooth((t - 2.75) / 1.19) : 0
  const tumble = spins >= 200 ? smooth((t - 3.26) / 0.73) : 0
  const x = wave(0.15) * sway * 18 + (a - b) * stride * 0.4 + sit * 8 + tumble * 5
  const y = 64.85 + 22 * rise - 11 * shift * (1 - rise) - 5 * Math.abs(wave(0.15)) * sway - 73 * sit
  const z = 32.56 + 38 * shift + 9 * rise + 44 * sit
  const waist = mix(land.waist, at(x, y, z), load)
  const pitch = 1.24 + 0.64 * shift + (PI - 1.98) * rise - 0.28 * sit + 0.4 * tumble
  const p = skeleton(waist, h, pitch, wave(0.05) * sway - tumble * 1.24, 0.26 * wave(-0.1) * sway)
  const blend = smooth(t / 0.36)
  p.freeHead = blend
  p.hips = pitchFrame(h, 1 + (pitch - 1) * blend)
  p.shoulders = mix(land.shoulders, p.shoulders, blend)
  p.root = mix(land.root, p.root, blend)
  p.head = pitchFrame(p.head, -0.17 * (1 - blend))
  for (const [i, l] of p.limbs.entries()) {
    const old = land.limbs[i],
      s = l.sign
    const foot = s > 0 ? a : b
    const heel = smooth((t - (s > 0 ? 0 : 0.08)) / 0.26)
    const ankle = at(s * (11.58 + foot * stride), 9.98 + sin(PI * foot) * 10, 84.85)
    l.hip = add(waist, h.right, 9 * s)
    const pole = at(s * (0.18 + 0.5 * sit), 0, -1)
    const target = mix(old.ankle, ankle, heel)
    target[1] += 6 * sin(PI * heel)
    leg(l, target, pole, scale(h.front, -1))
    if (heel < 1) {
      const line = unit(sub(l.ankle, l.hip))
      const oldPole = sub(old.knee, old.hip)
      const perp = unit(add(oldPole, line, -dot(line, oldPole)))
      l.knee = jointAt(l.hip, l.ankle, mix(perp, pole, heel), 42, 41)
      const angle = 1.47 * (1 - heel)
      l.toe = unit(add(at(0, -sin(angle), -cos(angle)), h.right, s * 0.08 * (1 - heel)))
      l.shin = unit(mix(old.shin, down, heel))
    }
    l.shoulder = add(p.shoulders, p.chest.right, 18 * s)
    const swing = wave(0.26) * sway
    const free = offset(
      l.shoulder,
      h,
      s * (18 + 24 * Math.abs(wave(0.1))) + swing * 20,
      -47 + 28 * s * swing + rise * 6,
      -15 + 25 * s * swing,
    )
    const catchFloor = s > 0 ? smooth((t - 2.76) / 0.88) * Number(spins >= 150) : 0
    const brace = at(70, 3, 116)
    const release = smooth((t - 0.28) / 0.5)
    const wrist = mix(old.wrist, mix(free, brace, catchFloor), release)
    wrist[1] = Math.max(3 + 18 * release * (1 - catchFloor), wrist[1])
    arm(l, wrist, at(s, 0, 1))
    const armLine = unit(sub(l.wrist, l.shoulder))
    const prior = sub(old.elbow, old.shoulder)
    const lateral = unit(add(prior, armLine, -dot(armLine, prior)))
    l.elbow = jointAt(l.shoulder, l.wrist, mix(lateral, at(s, 3 * tumble, 1), release ** 2))
    l.fingers = unit(
      mix(
        old.fingers,
        mix(unit(add(sub(l.wrist, l.elbow), h.front, -6)), at(0.7, 0, -1), catchFloor),
        release ** 2,
      ),
    )
  }
  return p
}

// Pose studies in the dancer's own right/up/forward coordinates.
// Wrist targets are relative to the shoulder, feet relative to the floor.
const standing = [
  // height, tilt, left & right wrist, left & right ankle
  [89, 0, [-2, -43, 11], [2, -43, 11], [-26, 10, 0], [26, 10, 0]],
  [88, 0.12, [-22, -50, -5], [-9, 21, 15], [-14, 10, -15], [14, 10, 12]],
  [89, -0.17, [30, -13, 19], [-31, -8, 24], [-22, 10, 0], [14, 10, 6]],
  [84, -0.11, [-11, -34, 22], [10, 56, 5], [-27, 10, 24], [27, 10, -22]],
  [89, 0, [-42, 39, 3], [42, 39, 3], [-29, 10, 0], [29, 10, 0]],
  [92, 0.06, [-56, 1, 10], [56, 1, 10], [-27, 54, 29], [5, 10, 0]],
  [60, -0.49, [-6, -44, 18], [54, 9, 13], [-70, 10, 0], [26, 10, 0]],
  [48, 0.2, [-7, -42, 31], [20, 20, 16], [-20, 10, 38], [24, 10, -41]],
  [36, 0, [13, -39, 30], [-13, -39, 30], [-43, 10, 0], [43, 10, 0]],
  [32, 1.15, [-28, -55, 4], [33, 45, 3], [-36, 10, 18], [62, 10, 0]],
  [71, 0.35, [-37, 34, 8], [0, -43, 11], [-11, 10, 0], [68, 76, 24]],
  [89, -0.24, [-43, -8, 25], [-10, 38, 16], [-12, 10, 0], [40, 32, 8]],
  [16, 0, [-6, -52, 3], [6, -52, 3], [-13, 17, 79], [13, 17, 79]],
  [38, 0.38, [-51, 2, 4], [42, -30, 14], [-53, 10, 26], [26, 10, -18]],
  [52, 0.15, [-53, 15, 5], [45, -24, 8], [-19, 10, 0], [54, 12, 38]],
]
// Each ankle vector starts at its own hip. The knee pole sets the fold.
const freezes = [
  [
    [-27, 34, 21],
    [27, 34, 21],
  ],
  [
    [-6, 82, 0],
    [45, 23, 0],
  ],
  [
    [-81, 6, 0],
    [81, 6, 0],
  ],
  [
    [-42, 61, -29],
    [15, 59, 47],
  ],
  [
    [2, 83, 0],
    [-2, 83, 0],
  ],
  [
    [40, 69, 10],
    [-38, 69, -11],
  ],
  [
    [-66, 46, 0],
    [25, 78, 0],
  ],
  [
    [0, 3, 82],
    [0, 3, 82],
  ],
  [
    [-18, 36, 0],
    [47, 66, 0],
  ],
  [
    [-56, -41, 27],
    [51, 64, 0],
  ],
]
export function victoryPose(n) {
  const row = standing[n - 1]
  const yaw = row ? (n === 13 ? 2.02 : PI + (n === 3 ? 0.46 : -0.25)) : n === 23 ? 1.15 : -0.32
  const h = axes(yaw, 0)
  const at = (o, x, y, z) => offset(o, h, x, y, row ? -z : z)
  const floor = (...v) => at([0, 0, 0], ...v)
  const raised = [19, 20, 21, 23, 24].includes(n)
  const height = row ? row[0] : raised ? 110 : 84
  const p = skeleton(
    [0, height, 0],
    h,
    n === 13 ? PI + 0.56 : row ? PI - ([2, 8, 9, 15].includes(n) ? 0.32 : 0) : 0,
    row ? row[1] : 0,
  )
  if (!row && !raised) p.freeHead = 0
  for (const [i, l] of p.limbs.entries()) {
    const s = l.sign
    const pole = floor(s * 0.48, 0, 1)
    if (row) {
      const ankle = floor(...row[4 + i])
      leg(l, ankle, pole, floor(0, 0, 1), ankle[1] === 10)
      const wrist = at(l.shoulder, ...row[2 + i])
      const support = (n === 10 && i === 0) || n === 13
      if (support) wrist[1] = 3
      arm(l, wrist, floor(s, -0.55, -0.65), support ? floor(0, 0, 1) : undefined)
    } else {
      leg(l, at(l.hip, ...freezes[n - 16][i]), floor(s * 0.65, 0, 1), h.front, false)
      const open = n === 25 || (i === 0 && [22, 24].includes(n))
      const wrist = open
        ? at(l.shoulder, s * 53, n === 24 ? -19 : s * 7, 9)
        : floor(n === 24 ? 12 : s * (raised ? 22 : 31), 3, raised ? 4 : 18)
      arm(l, wrist, floor(s, 0, -1), open ? undefined : unit(floor(s * 0.25, 0, 1)))
    }
  }
  return p
}
