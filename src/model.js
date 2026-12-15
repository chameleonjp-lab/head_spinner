import { add, sub, mix, scale, unit, cross, dot, up, smooth } from './pose.js'
const { sin, cos, PI } = Math
const skin = 0xad684c,
  white = 0xfff4dc,
  ink = 0x202532,
  denim = 0x3f516d,
  red = 0xf44117
const at = (origin, x, y, z, a, b, c) => [
  origin[0] + x[0] * a + y[0] * b + z[0] * c,
  origin[1] + x[1] * a + y[1] * b + z[1] * c,
  origin[2] + x[2] * a + y[2] * b + z[2] * c,
]
const tint = (c, f) => [16, 8, 0].map((n) => (((c >> n) & 255) * f) / 255)

// A ring follows a bone, blending adjacent frames across each joint.
// The same topology is reused across poses. All fabric folds are in local space.
export function dancer(buffer) {
  const count = new Uint16Array(buffer, 0, 1)[0]
  const indexBytes = buffer.byteLength - 2 - 9 * count
  if (!count || count > 20000 || indexBytes <= 0 || indexBytes % 6 || indexBytes > 180000)
    throw Error('Invalid head mesh')
  const points = new Int16Array(buffer, 2, 3 * count)
  const colors = new Uint8Array(buffer, buffer.byteLength - 3 * count)
  const faces = new Uint16Array(buffer, 2 + 6 * count, indexBytes / 2)
  if (faces.some((i) => i >= count)) throw Error('Invalid head mesh index')
  const data = new Float32Array(40000 * 9),
    indices = new Uint16Array(230000)
  // Invariant cross-sections, indexed by the same topology as the GPU buffer.
  const local = new Float32Array(40000 * 3)
  const ranges = {}
  const gloss = new Uint8Array(40000)
  const wrinkles = new Float32Array(40000)
  let finish = 0
  let v = 0,
    n = 0,
    building = true
  function vertex(p, color) {
    const i = v++ * 9
    data[i] = p[0]
    data[i + 1] = p[1]
    data[i + 2] = p[2]
    if (building) {
      data.set(color, i + 6)
      gloss[v - 1] = finish
    }
  }
  function rigid(o, x, y, z, a, b, c, color) {
    const k = v * 3
    if (building) {
      local[k] = a
      local[k + 1] = b
      local[k + 2] = c
    }
    vertex(at(o, x, y, z, local[k], local[k + 1], local[k + 2]), color)
  }
  function tri(a, b, c) {
    if (building) {
      indices[n++] = a
      indices[n++] = b
      indices[n++] = c
    }
  }
  function surface(rows, segments, point) {
    for (let i = 0; i < rows; i++) {
      const base = v
      for (let j = 0; j < segments; j++) {
        point(i, (j * 2 * PI) / segments, j)
        if (i && building) {
          const a = base + j,
            b = base + ((j + 1) % segments)
          tri(a - segments, b - segments, b)
          tri(a - segments, b, a)
        }
      }
    }
  }
  function oval(o, x, y, z, a, b, c, color, num = 12) {
    surface(9, num, (i, h) => {
      if (!building) return rigid(o, x, y, z)
      const l = ((i - 4) * PI) / 8
      rigid(
        o,
        x,
        y,
        z,
        a * cos(h) * cos(l),
        b * sin(l),
        c * sin(h) * cos(l),
        building && tint(color, 1),
      )
    })
  }
  function shell(origin, { right, axis, front }, profile, color, fold = 0, num = 32) {
    surface(profile.length, num, (i, h, j) => {
      if (!building) return rigid(origin, right, axis, front)
      const [y, a, b, c = 0] = profile[i]
      const f = 1 + fold * (0.55 * sin(5 * h + y * 0.45) + 0.45 * cos(8 * h - y * 0.85))
      rigid(
        origin,
        right,
        axis,
        front,
        cos(h) * a * f,
        y,
        sin(h) * b * f + c,
        building && tint(typeof color === 'function' ? color(i, j) : color, f),
      )
    })
  }
  function face({ head, root }) {
    const { right: x, axis: y, front: z } = head
    for (let i = 0; i < count; i++) {
      const k = i * 3
      vertex(
        at(root, x, y, z, points[k] / 100, points[k + 1] / 100 - 10, points[k + 2] / 100),
        building && [
          colors[k] / 155 + 0.11,
          colors[k + 1] / 165 + 0.06,
          colors[k + 2] / 175 + 0.045,
        ],
      )
    }
    if (building) {
      indices.set(faces)
      n = faces.length
    }
    for (const s of [-1, 1]) {
      const eye = at(root, x, y, z, s * 3, 3.2, 8.1)
      oval(eye, x, y, z, 1.29, 1.28, 1.29, 0xdfc5ae)
      oval(add(eye, z, 1.21), x, y, z, 0.57, 0.6, 0.15, 0x231312)
      oval(at(eye, x, y, z, 0.2 * s, 1.45, 1.65), x, y, z, 1.93, 0.31, 0.33, 0x2e1b18)
    }
    finish = 18
    if (building) ranges.cap = [v * 9]
    shell(
      root,
      head,
      [
        [-10, 0.01, 0.01],
        [-9.95, 2, 2.3],
        [-9.45, 4.5, 5],
        [-8.2, 6.6, 7.4],
        [-6, 8, 9.5],
        [-3, 8.7, 10.6],
        [0, 8.85, 11],
        [1.2, 8.7, 10.9],
        [1.4, 7.5, 9.8],
      ],
      red,
      0.009,
    )
    shell(
      root,
      head,
      [
        [-3, 8.9, 10.8],
        [-2.7, 9.2, 11.15],
        [0.9, 9.3, 11.28],
        [1.32, 9, 11],
        [1.46, 8, 10],
      ],
      (i, j) => (j % 2 ? red : 0xcd3616),
      0,
      88,
    )
    if (building) ranges.cap[1] = v * 9
  }
  function limb(a, b, c, guide, leg, sign) {
    const first = unit(sub(b, a)),
      second = unit(sub(c, b))
    const steps = 44
    const flex = 1 - dot(first, second)
    const tension = Math.abs(dot(first, guide))
    // Keep the seam in the bend plane even as the forearm sweeps past the face.
    const hinge = leg ? null : scale(unit(cross(first, second)), sign)
    let origin, x, z, axis, r
    // Evaluate the local folds once. Compress the inside of a flexing
    // joint and draw fabric taut over the shoulder and upper thigh.
    function emit(i, color) {
      const k = v * 3
      const stretch = i < 12 ? (tension * (12 - i)) / 12 : 0
      const f = 1 + flex * wrinkles[v]
      vertex(
        at(origin, x, axis, z, local[k] * f, local[k + 1], local[k + 2] * (f - 0.08 * stretch)),
        color,
      )
      if (!leg) data[(v - 1) * 9 + 1] = Math.max(0.16, data[(v - 1) * 9 + 1])
    }
    surface(steps + 1, 28, (i, h, j) => {
      const t = i / steps
      if (!j) {
        const joint = smooth((t - 0.39) / 0.22)
        axis = unit(mix(first, second, joint))
        if (leg) {
          z = unit(cross(guide, axis))
          x = cross(axis, z)
        } else {
          x = hinge
          z = cross(x, axis)
        }
        origin = mix(add(b, sub(b, a), 2 * t - 1), add(b, sub(c, b), 2 * t - 1), joint)
        if (i < 4) origin = add(origin, first, (i - 4) * 1.95)
        if (building) {
          // Deltoid, relaxed upper sleeve, elbow crease, forearm and ribbed cuff.
          const widths = [8.2, 9.6, 8.7, 8.0, 7.5, 6.45, 6.9, 6.35, 5.8, 5.3, 4.4, 3.35]
          const k = Math.min(10, Math.floor(i / 4))
          r = leg
            ? 11.25 - t * 4.45 + 0.75 * sin(3 * PI * t) + 0.44 * sin(PI * t)
            : widths[k] + (widths[k + 1] - widths[k]) * (i / 4 - k)
          if (i < 4) r *= Math.sqrt(1 - (1 - i / 4) ** 2)
          if (i > steps - 5) r *= leg ? 0.71 : 0.85
          if (i === steps) r *= 0.52
        }
      }
      if (!building) return emit(i)
      const folds =
        (0.032 * sin(5 * h + (leg ? 7 : 11) * t + sign) +
          0.023 * sin(i * 1.35 + 3 * sin(h * 2 + t * 9)) +
          0.026 * cos(i * 0.73 + 2 * h + sign * t)) *
        (i > steps - 5 ? 0.16 : 1)
      // Shoulder gussets and reinforced cargo pockets.
      const outer = leg && (sign > 0 ? j < 4 || j > 24 : Math.abs(j - 14) < 4)
      const pocket = outer && i > 8 && i < 18
      const radius = r * (1 + folds) + (pocket ? (i === 10 ? 1.5 : 0.75) : 0)
      const depth = leg ? 1.08 : 0.9 + 0.09 * cos(PI * t)
      const crease = !leg && i > 17 && i < 26 ? 0.55 * sin(2 * i + h) * sin(h) ** 2 : 0
      let color = leg ? denim : white
      if (leg && (j === 0 || j === 14)) color = 0xa5b4c1
      if (pocket) color = i === 11 ? ink : 0x334563
      if (!leg && i > 9 && i < 17) color = sign > 0 ? red : ink
      if (!leg && (i === 18 || i === 20)) color = ink
      if (i > steps - 5) color = leg ? ink : 0xe2dece
      const k = v * 3
      local[k] = radius * cos(h)
      local[k + 1] = crease
      local[k + 2] = radius * sin(h) * depth
      wrinkles[v] =
        Math.exp(-((i - 22) ** 2) / 26) *
        (0.055 * sin(i * 1.9 + 1.6 * cos(h) + sign) - 0.026) *
        (1 + sin(h) * (leg ? 1 : sign))
      emit(i, tint(color, (1 + folds) * (i === steps - 4 ? 0.65 : 1)))
    })
  }
  function hand({ wrist: o, fingers: z, sign: s }) {
    const x = unit(cross(up, z)),
      y = cross(z, x)
    // Wrist and thenar pad overlap the cuff. The palm and fingertips
    // share a support plane 3 cm below the wrist when the hand is open.
    oval(o, x, y, z, 3.2, 2.8, 3.4, skin)
    oval(add(o, z, 4.8), x, y, z, 4.5, 3, 5.95, skin)
    oval(at(o, x, y, z, -2.3 * s, -1.1, 4), x, y, z, 2.45, 1.9, 4.6, skin)
    for (let j = 0; j < 4; j++) {
      const k = (j - 1.5) * s
      const len = [7.4, 8.3, 7.8, 6.25][j]
      const base = at(o, x, y, z, k * 2.06, 0, 8.0 - Math.abs(k) * 0.45)
      const load = 1 - smooth((o[1] - 3) / 12)
      const finger = unit(add(z, x, k * (0.055 + 0.16 * load)))
      const lateral = cross(y, finger)
      surface(8, 8, (i, h) => {
        // Uncurl from the knuckles as the heel of the hand takes weight.
        const curl = (1 - load) * (i / 7) ** 2 * (2.2 + j * 0.52)
        const joint = add(base, y, -curl)
        if (!building) return rigid(joint, lateral, y, finger)
        const radius = [1.14, 1.13, 1, 1.04, 0.87, 0.9, 0.74, 0][i]
        const height = radius * [1.55, 1.4, 1.18, 1.06, 1, 1, 1, 1][i]
        rigid(
          joint,
          lateral,
          y,
          finger,
          cos(h) * radius,
          height * (1 + sin(h)) - 3 + (i === 7 ? 0.6 : 0),
          (len * i) / 7,
          tint(skin, i === 3 ? 0.84 : 1),
        )
      })
    }
    oval(
      at(o, x, y, z, -4.9 * s, -1.5, 6.3),
      x,
      y,
      unit(add(z, x, -s * 0.85)),
      1.45,
      1.5,
      5.5,
      skin,
    )
  }
  function shoe({ ankle: o, shin, toe }) {
    const x = unit(cross(shin, toe)),
      y = cross(toe, x)
    const axes = { right: x, axis: y, front: toe }
    shell(
      o,
      axes,
      [
        [-6, 4, 5],
        [-3, 5, 6],
        [-1.3, 5.25, 8.3, 1.8],
        [0, 5.55, 10.4, 3.5],
        [2, 5.9, 12, 4],
        [4, 6.15, 13.5, 5.35],
        [6, 6.2, 13.6, 5.38],
        [6.4, 6.3, 13.7, 5.4],
        [9, 6.3, 13.7, 5.4],
        [9.6, 6, 13, 5.4],
        [9.7, 0, 0],
      ],
      (i, j) =>
        i >= 9
          ? ink
          : i === 6
            ? 0x958e82
            : i > 6
              ? white
              : j < 4 || (j > 12 && j < 20)
                ? red
                : i < 3
                  ? 0xc7c2b5
                  : white,
    )
    for (let i = 0; i < 5; i++)
      oval(at(o, x, y, toe, 0, -3.7 + i, 5 + i * 2), x, y, toe, 4.1, 0.63, 0.6, ink, 8)
    for (let i = 0; i < 8; i++)
      oval(
        at(o, x, y, toe, 0, 9.65, -4 + 2.77 * i),
        x,
        y,
        toe,
        i === 0 || i === 7 ? 4 : 5,
        0.33,
        i % 3 ? 0.77 : 1,
        i < 2 ? red : 0x50515b,
        8,
      )
  }
  function body(p) {
    const { chest, hips, root, shoulders, waist } = p
    oval(mix(root, shoulders, 0.77), chest.right, chest.axis, chest.front, 6.5, 10, 6.6, skin)
    oval(waist, hips.right, hips.axis, hips.front, 18, 13, 13.6, denim, 32)
    // Weighted spine between shoulder and belt, with separate ribbing and zip.
    let axis, x, z
    surface(44, 48, (i, h, j) => {
      const t = (i - 5) / 36,
        w = smooth(t)
      if (!j) {
        axis = mix(add(shoulders, chest.axis, 52 * t), add(waist, hips.axis, 52 * (t - 1)), w)
        x = unit(mix(chest.right, hips.right, w))
        z = unit(mix(chest.front, hips.front, w))
      }
      const width = 22 - 4 * w - 2 * sin(w * PI),
        depth = 13 + 1.1 * sin(PI * w)
      const hem = i > 37,
        collar = i < 3
      const fold =
        1 +
        (hem || collar
          ? -0.065
          : 0.025 * sin(6 * h + i * 0.4) +
            0.019 * cos(i * 0.95 + 2 * sin(h * 3 + i * 0.2)) +
            0.016 * sin(3 * h - i * 0.55))
      const f = fold * (i < 6 ? [0.4, 0.48, 0.46, 0.77, 0.92, 1][i] : i === 43 ? 0.74 : 1)
      const pocket = i >= 23 && i <= 32 && Math.abs(j - 12) === Math.round(3 + (i - 23) * 0.38)
      const trim = collar || j === 12 || i === 38 || pocket
      const shade = trim ? ink : hem ? 0xe5dfcf : i === 12 ? red : i === 10 ? 0x5c5c60 : white
      vertex(
        add(add(axis, x, width * f * cos(h)), z, depth * f * sin(h)),
        building && tint(shade, fold),
      )
    })
  }
  function normals() {
    for (let i = 0; i < v * 9; i += 9) data[i + 3] = data[i + 4] = data[i + 5] = 0
    for (let i = 0; i < n; i += 3) {
      const a = indices[i] * 9,
        b = indices[i + 1] * 9,
        c = indices[i + 2] * 9
      const x = data[b] - data[a],
        y = data[b + 1] - data[a + 1],
        z = data[b + 2] - data[a + 2]
      const u = data[c] - data[a],
        w = data[c + 1] - data[a + 1],
        q = data[c + 2] - data[a + 2]
      for (let k = i; k < i + 3; k++) {
        const d = indices[k] * 9
        data[d + 3] += y * q - z * w
        data[d + 4] += z * u - x * q
        data[d + 5] += x * w - y * u
      }
    }
  }
  return (p) => {
    v = 0
    finish = 117
    face(p)
    {
      let low = Infinity
      for (let i = count * 9 + 1; i < v * 9; i += 9) low = Math.min(low, data[i])
      for (let i = 1; i < v * 9; i += 9) data[i] -= low - (p.root[1] - 10)
    }
    finish = 35
    body(p)
    for (const l of p.limbs) {
      finish = 27
      limb(l.hip, l.knee, l.ankle, p.hips.right, true, l.sign)
      limb(l.shoulder, l.elbow, l.wrist, p.chest.front, false, l.sign)
      const start = v * 9
      finish = 120
      hand(l)
      const sole = v * 9
      finish = 208
      shoe(l)
      if (building) ranges['hand' + l.sign] = [start, sole]
      if (building) ranges['shoe' + l.sign] = [sole, v * 9]
    }
    normals()
    building = false
    return {
      ranges,
      gloss: gloss.subarray(0, v),
      vertices: data.subarray(0, v * 9),
      indices: indices.subarray(0, n),
    }
  }
}
