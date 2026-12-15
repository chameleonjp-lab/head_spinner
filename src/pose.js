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
function axes(angle, lean) {
  const x = [cos(lean), -sin(lean), 0]
  return {
    right: add(scale(x, cos(angle)), [0, 0, -sin(angle)]),
    axis: [sin(lean), cos(lean), 0],
    front: add(scale(x, sin(angle)), [0, 0, cos(angle)]),
  }
}
// Elbow pole is behind and outside the chest. Solve a fixed-length two-link arm.
function elbow(a, b, pole) {
  const d = sub(b, a),
    length = Math.hypot(...d),
    line = unit(d)
  const along = (31 * 31 - 27 * 27 + length * length) / (2 * length)
  const normal = unit(add(pole, line, -dot(line, pole)))
  return add(add(a, line, along), normal, Math.sqrt(Math.max(0, 31 * 31 - along * along)))
}
export function pose(r, time, drag = 0, home = false) {
  const t = r?.time ?? 0,
    speed = r?.speed ?? 0,
    dir = r?.direction ?? 1
  const turns = r?.turns ?? 0,
    release = smooth(turns * 12)
  const fall = r?.end ? Math.max(0, time - t) : 0
  const brake = smooth(fall / 0.31),
    catchHand = smooth((fall - 0.22) / 0.19)
  const lower = smooth((fall - 0.41) / 0.53)
  const j = r?.judgment,
    age = t - (j?.at ?? -10)
  const recover = j && j.word !== 'bad' ? 1 - smooth(age / 0.19) : 0
  const shake = j?.word === 'NICE' ? sin(age * 31) * 1.9 * (1 - smooth(age / 0.32)) : 0
  let tilt = r?.lean || 0
  if (r?.mark) {
    tilt *= smooth((t - r.mark.at) / 0.07)
    if (j?.word === 'bad' && r.mark.misses) tilt = j.lean + (tilt - j.lean) * smooth((age + fall) / 0.08)
  } else if (j) tilt = j.lean * recover + shake
  const side = r?.mark?.side ?? 1
  const lean = ((tilt + (18 * side - tilt) * brake) * PI) / 180
  const kick = (delay) => {
    let sum = 0
    for (const at of r?.boosts ?? []) {
      const u = t - at - delay
      sum += smooth(u / 0.105) * (1 - smooth((u - 0.105) / 0.19))
    }
    return Math.tanh(sum * 1.18) * (1 - brake)
  }
  const recent = (r?.boosts ?? []).reduce((sum, at) => sum + 0.35 * (1 - smooth((t - at) / 0.105)), 0)
  const fast = smooth((speed - recent - 0.65) / 3.8)
  const twist = kick(0),
    tuck = kick(0.025)
  const pull = release * (0.67 * fast + (1 - 0.57 * fast) * tuck)
  let yaw = (turns % 1) * tau * dir
  // Brake in the original direction and plant both hands before shifting weight.
  const stop = (side * PI) / 2
  const arc = ((stop - yaw) * dir + tau * 2) % tau
  yaw += dir * (arc < 0.38 ? arc + tau : arc) * (1 - (1 - clamp(fall / 0.31)) ** 2)
  const phase = time + (r?.phase ?? 0)
  const idle = sin(phase * 2.7) * (1 - release)
  const shoulderYaw = yaw - dir * release * (0.09 + 0.28 * twist + 0.04 * sin(t * 9)) * (1 - brake)
  const hipYaw =
    yaw +
    (((r?.drag ?? drag) * 0.38 + (home ? 0.34 : 0)) * (1 - release) +
      dir * release * (0.14 + 0.28 * tuck + 0.05 * sin(t * 8))) *
      (1 - brake)
  const chest = axes(shoulderYaw, lean + (side * 1.24 - lean) * lower)
  const hips = axes(hipYaw, lean + (side * 1.0 - lean) * lower)
  const head = axes(yaw, lean * 0.43 + side * 0.94 * lower)
  // Rise measured from the sole profile at full compression (toe rests at y = 0).
  const root = [-side * (32 * lower + 49 * lower * (1 - lower)), 10 + 19.609 * lower, 0]
  const shoulders = add(root, chest.axis, 22 + idle * 0.36)
  const waist = add(shoulders, hips.axis, 52)
  const limbs = []
  for (const sign of [-1, 1]) {
    const out = scale(chest.right, sign)
    const shoulder = add(shoulders, out, 18)
    const spread = release * (1 - catchHand)
    const reach = 28 - 25 * pull + 10 * recover * smooth(age / 0.07) + (3 * Math.abs(tilt)) / 18
    const free = add(add(shoulder, out, reach), chest.front, 31 - 4 * pull)
    free[1] += 9 + 16 * pull + 4 * sign * sin(t * 7)
    const palm = add(scale(out, 30), chest.front, 18)
    palm[0] = sign * 30 * cos(shoulderYaw) + 18 * sin(shoulderYaw)
    palm[1] = 3
    const wrist = mix(palm, free, spread)
    const joint = elbow(shoulder, wrist, add(out, chest.front, -0.85))
    const fingers = unit([
      sin(shoulderYaw) + sign * 0.28 * cos(shoulderYaw),
      spread * (0.25 + pull),
      cos(shoulderYaw) - sign * 0.28 * sin(shoulderYaw),
    ])
    const hip = add(waist, hips.right, sign * 9)
    const open =
      Math.max(
        0.13,
        0.74 -
          0.68 * Math.abs(lean) -
          0.42 * pull -
          0.16 * fast * release +
          0.045 * sin(phase * 3 + sign),
      ) *
        (1 - lower) +
      0.13 * lower
    const bend = (sign > 0 ? 1.04 : 0.24) + pull * 0.83
    const pitch = (bend * 0.67 + 0.06 * sin(phase * 4)) * (1 - lower) + 1.86 * lower
    const axis = add(scale(hips.axis, cos(open)), hips.right, sign * sin(open))
    const leg = (a) => add(scale(axis, cos(a)), hips.front, sin(a))
    const knee = add(hip, leg(pitch), 42)
    const shinAngle = pitch - bend * (1 - lower) - 1.18 * lower - 2.2 * lower * (1 - lower)
    const shin = leg(shinAngle)
    const ankle = add(knee, shin, 41)
    const toe = leg(shinAngle + PI / 2 - 0.34 * (1 - lower))
    limbs.push({ sign, shoulder, elbow: joint, wrist, fingers, hip, knee, ankle, toe, shin })
  }
  return { root, head, chest, hips, shoulders, waist, limbs, yaw, lean }
}
