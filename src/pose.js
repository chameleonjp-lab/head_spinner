// Right-handed world in cm. The floor is y = 0, the camera faces -Z.
export const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]]
export const sub = (a, b) => add(a, b, -1)
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u]
export const unit = (a) => scale(a, 1 / (Math.hypot(...a) || 1))
export const mix = (a, b, t) => add(a, sub(b, a), t)
const { sin, cos, PI } = Math,
  tau = 2 * PI
const clamp = (x) => Math.min(1, Math.max(0, x))
export function smooth(t) {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}
export const up = [0, 1, 0]
export function axes(angle, lean) {
  const x = [cos(lean), -sin(lean), 0]
  return {
    right: add(scale(x, cos(angle)), [0, 0, -sin(angle)]),
    axis: [sin(lean), cos(lean), 0],
    front: add(scale(x, sin(angle)), [0, 0, cos(angle)]),
  }
}
// Fold in the dancer’s sagittal plane, whatever the final heading.
export function pitchFrame(frame, angle) {
  const { right, axis, front } = frame
  return {
    right,
    axis: add(scale(axis, cos(angle)), front, sin(angle)),
    front: add(scale(front, cos(angle)), axis, -sin(angle)),
  }
}
// Elbow pole is behind and outside the chest. Solve a fixed-length two-link arm.
export function jointAt(a, b, pole, upper = 31, lower = 27) {
  const d = sub(b, a),
    length = Math.hypot(...d),
    line = unit(d)
  const along = (upper * upper - lower * lower + length * length) / (2 * length)
  const normal = unit(add(pole, line, -dot(line, pole)))
  return add(add(a, line, along), normal, Math.sqrt(Math.max(0, upper * upper - along * along)))
}
export function pose(r, time, drag = 0, home = false) {
  const t = r?.time ?? 0,
    speed = r?.speed ?? 0,
    dir = r?.direction ?? 1
  const turns = r?.turns ?? 0,
    release = smooth(turns * 12)
  const fall = r?.end ? Math.max(0, time - t) : 0
  const brake = smooth(fall / 0.29)
  const lower = smooth((fall - 0.41) / 0.53)
  const j = r?.judgment,
    age = t - (j?.at ?? -10)
  const recover = j && j.word !== 'bad' ? 1 - smooth(age / 0.19) : 0
  const nice = j?.word === 'NICE'
  const settle =
    j && j.word !== 'bad'
      ? smooth(age / (nice ? 0.11 : 0.065)) * (1 - smooth((age - 0.08) / (nice ? 0.23 : 0.11)))
      : 0
  const shake = j?.word === 'NICE' ? sin(age * 31) * 1.9 * (1 - smooth(age / 0.32)) : 0
  const tilt = r?.mark ? r.inclination(fall) : (j?.lean ?? 0) * recover + shake
  const side = r?.mark?.side ?? 1
  const lean = ((tilt + (18 * side - tilt) * brake) * PI) / 180
  const kick = (delay) => {
    let sum = 0
    for (const { at } of r?.boosts ?? []) {
      const u = t - at - delay
      sum += smooth(u / 0.105) * (1 - smooth((u - 0.105) / 0.19))
    }
    return Math.tanh(sum * 1.18) * (1 - brake)
  }
  const recent = (r?.boosts ?? []).reduce(
    (sum, { at, amount }) => sum + amount * (1 - smooth((t - at) / 0.105)),
    0,
  )
  const fast = smooth((speed - recent - 0.65) / 3.8)
  const twist = kick(0),
    tuck = kick(0.025)
  const pull = release * (0.67 * fast + (1 - 0.57 * fast) * tuck)
  // Integrate a linear loss of angular speed. The palms lock only after rest.
  const u = clamp(fall / 0.29)
  const yaw = ((turns % 1) + speed * 0.29 * (u - (u * u) / 2)) * tau * dir
  const phase = time + (r?.phase ?? 0)
  const idle = sin(phase * 2.7) * (1 - release)
  // Wind up from a three-quarter stance. Fade the offset before free spin.
  const ready = home ? 1 : 0.72 * (1 - smooth(t / 0.46))
  const stance = 0.45 * ready
  const shoulderYaw =
    yaw + stance - dir * release * (0.09 + 0.28 * twist + 0.04 * sin(t * 9)) * (1 - brake)
  const hipYaw =
    yaw +
    ((r?.drag ?? drag) * 0.38 * (1 - release) +
      0.81 * ready +
      dir * release * (0.14 + 0.28 * tuck + 0.05 * sin(t * 8))) *
      (1 - brake)
  // Keep the load over the catching side through hand contact. Then transfer
  // weight from the crown to the palms before completing the sagittal fold.
  const brace = smooth((fall - 0.32) / 0.21)
  const lateral = lean * (1 - brace)
  const chest = pitchFrame(
    axes(shoulderYaw, lateral),
    -0.105 * ready + 0.26 * brace + 0.98 * lower + settle * (nice ? -0.085 : 0.05),
  )
  const hips = pitchFrame(
    axes(hipYaw, lateral),
    -0.08 * ready + 0.16 * brace + 0.84 * lower + settle * (nice ? 0.055 : -0.025),
  )
  const head = pitchFrame(
    axes(yaw + 0.55 * ready, lateral * 0.43),
    -0.085 * ready + 0.12 * brace + 0.95 * lower,
  )
  const heading = axes(yaw, 0)
  const root = add(
    [0, 10 + 19.609 * lower, 0],
    heading.front,
    -32 * lower - 49 * lower * (1 - lower),
  )
  const shoulders = add(root, chest.axis, 22 + idle * 0.36)
  const waist = add(shoulders, hips.axis, 52)
  // Select a lead arm once from the integrated braking arc. In profile
  // the trailing palm stays forward to catch the subsequent weight shift.
  const stopYaw = ((turns % 1) + speed * 0.145) * tau * dir
  const leadArm = side * cos(stopYaw) < 0 ? -1 : 1
  const limbs = []
  for (const sign of [-1, 1]) {
    const out = scale(chest.right, sign)
    const shoulder = add(shoulders, out, 18)
    const lead = sign === leadArm
    const catchHand = smooth((fall - 0.14 - (lead ? 0 : 0.065)) / 0.2)
    // Let the pushing hand leave after its partner. Keep the launch time
    // independent of the number of turns already earned on a fast swipe.
    const lift = smooth(t / (sign === dir ? 0.165 : 0.12))
    const spread = lift * (1 - catchHand)
    const reach = 28 - 25 * pull + settle * (nice ? 2 + 6 * sign : 10) + (3 * Math.abs(tilt)) / 18
    const free = add(
      add(shoulder, out, reach),
      chest.front,
      31 - 4 * pull + sign * dir * 3.6 * (1 - brake),
    )
    free[1] +=
      settle * (nice ? sign * 11 : -6) +
      9 +
      16 * pull +
      sign * (5.6 * sin(t * 5.8) + 4.6 * dir * (1 - brake))
    // In the three-quarter start, brace wider on the near (left) side.
    // Each arm unloads on its own lift clock. Home and landing stay separate.
    const support = home || r?.end ? 0 : 1 - lift
    const behind = fall && lead ? smooth((-side * sin(stopYaw) - 0.3) / 0.55) : 0
    const loaded = ready * (1 - lift)
    const fan = 0.28 - 0.19 * loaded + 0.75 * behind * catchHand
    let fingers = unit([
      sin(shoulderYaw) + sign * fan * cos(shoulderYaw),
      spread * (0.25 + pull),
      cos(shoulderYaw) - sign * fan * sin(shoulderYaw),
    ])
    let pole = add(add(out, chest.front, -0.85 - 0.72 * loaded), up, 1.65 * loaded)
    let palm
    if (support) {
      // Start at rest and approach the spin rate without overshooting it.
      // Only the lag uses unwrapped turns so crossing a full turn is smooth.
      const lag = 0.22
      const handYaw = yaw - dir * lag * Math.tanh((turns * tau) / lag)
      const start = axes(handYaw, 0)
      palm = add(scale(start.right, sign < 0 ? -51 : 48), start.front, 5)
      palm[1] = 6
      const bend = add(scale(start.right, sign < 0 ? -0.45 : 0.7), start.front, -1)
      bend[1] = 0.7
      pole = mix(pole, bend, support)
      const angle = handYaw + sign * 1.34
      fingers = unit(mix(fingers, [sin(angle), 0, cos(angle)], support))
    } else {
      // When turning away from the fall, reach beside the ribs and back.
      const plant = fall ? heading : axes(yaw * release + stance, 0)
      palm = add(
        scale(plant.right, sign * (30 + 6 * ready)),
        plant.front,
        18 + 17 * ready - 34 * behind,
      )
      palm[1] = 3
    }
    const wrist = mix(palm, free, spread)
    const joint = jointAt(shoulder, wrist, pole)
    const hip = add(waist, hips.right, sign * 9)
    // The trailing knee stays flexed while the leading leg starts its descent.
    const drop = smooth((fall - 0.41 - (sign > 0 ? 0.035 : 0)) / 0.53)
    const open =
      Math.max(
        0.13,
        0.73 +
          (sign > 0 ? 0.14 : 0.005) * ready -
          0.78 * Math.abs(lean) -
          0.42 * pull -
          0.16 * fast * release +
          0.045 * sin(phase * 3 + sign),
      ) *
        (1 - drop) +
      0.13 * drop
    const bend = (sign > 0 ? 1.04 + 0.31 * ready : 0.24) + pull * 0.83
    const pitch =
      (bend * 0.67 - (sign > 0 ? 0.12 : 0.13) * ready + 0.06 * sin(phase * 4)) * (1 - drop) +
      1.86 * drop
    const axis = add(scale(hips.axis, cos(open)), hips.right, sign * sin(open))
    const outward = add(scale(hips.right, sign * cos(open)), hips.axis, -sin(open))
    const rotate = (sign > 0 ? 0.93 : -0.85) * ready + sign * 0.19 * release * (1 - brake)
    const forward = add(scale(hips.front, cos(rotate)), outward, sin(rotate))
    const leg = (a) => add(scale(axis, cos(a)), forward, sin(a))
    const knee = add(hip, leg(pitch), 42)
    const shinAngle = pitch - bend * (1 - drop) - 1.18 * drop - 2.2 * drop * (1 - drop)
    const shin = leg(shinAngle)
    const ankle = add(knee, shin, 41)
    const toe = leg(shinAngle + PI / 2 - 0.34 * (1 - drop))
    limbs.push({ sign, shoulder, elbow: joint, wrist, fingers, support, hip, knee, ankle, toe, shin })
  }
  return { root, head, chest, hips, shoulders, waist, limbs, yaw, lean }
}
