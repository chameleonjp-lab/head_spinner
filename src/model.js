import { add, sub, mix, scale, unit, cross, dot, up, smooth } from './pose.js'
const { sin, cos, PI } = Math
const skin = 0x95593e,
  white = 0xeee7d9,
  ink = 0x202532,
  denim = 0x3d4654,
  red = 0xf33819
const at = (origin, x, y, z, a, b, c) => [
  origin[0] + x[0] * a + y[0] * b + z[0] * c,
  origin[1] + x[1] * a + y[1] * b + z[1] * c,
  origin[2] + x[2] * a + y[2] * b + z[2] * c,
]
const tint = (c, f) => [16, 8, 0].map((n) => (((c >> n) & 255) * f) / 255)

// A ring follows a bone, blending adjacent frames across each joint.
// The same topology is reused across poses. All fabric folds are in local space.
export function dancer(buffer, { splitColor = false } = {}) {
  const count = new Uint16Array(buffer, 0, 1)[0]
  const indexBytes = buffer.byteLength - 2 - 9 * count
  if (!count || count > 20000 || indexBytes <= 0 || indexBytes % 6 || indexBytes > 180000)
    throw Error('Invalid head mesh')
  const points = new Int16Array(buffer, 2, 3 * count)
  // Keep the original double-precision conversion until the final vertex write.
  const headLocal = Float64Array.from(points, (value, i) => value / 100 - (i % 3 === 1 ? 10 : 0))
  const colors = new Uint8Array(buffer, buffer.byteLength - 3 * count)
  const faces = new Uint16Array(buffer, 2 + 6 * count, indexBytes / 2)
  if (faces.some((i) => i >= count)) throw Error('Invalid head mesh index')
  // The WebGL stream changes only position and normal. Canvas reads the
  // original interleaved layout. Both paths retain the same float precision.
  const stride = splitColor ? 6 : 9
  const paint = splitColor ? new Float32Array(40000 * 3) : null
  const data = new Float32Array(40000 * stride),
    indices = new Uint16Array(230000)
  // Invariant cross-sections, indexed by the same topology as the GPU buffer.
  const local = new Float32Array(40000 * 3)
  // Reuse selected silhouette vertices in the light pass. Thin details such
  // as laces keep full camera geometry without doubling their fragment cost.
  const casters = []
  let mesh
  const ranges = {}
  const printUV = new Float32Array(40000 * 2)
  const gloss = new Uint8Array(40000)
  const wrinkles = new Float32Array(40000)
  let finish = 0
  let v = 0,
    n = 0,
    building = true
  function vertex(p, color) {
    const i = v++ * stride
    data[i] = p[0]
    data[i + 1] = p[1]
    data[i + 2] = p[2]
    if (building) {
      if (paint) paint.set(color, (v - 1) * 3)
      else data.set(color, i + 6)
      gloss[v - 1] = finish
    }
  }
  function rigid(o, x, y, z, a, b, c, color) {
    const k = v * 3
    local[k] = a
    local[k + 1] = b
    local[k + 2] = c
    vertex(at(o, x, y, z, local[k], local[k + 1], local[k + 2]), color)
  }
  // Contiguous rigid details (eyes, seams, laces) have the same transform.
  // Reuse the local coordinates and skip the surface callbacks after setup.
  function transform(o, x, y, z, length, source = local) {
    const end = v + length
    for (let j = v * stride, k = v * 3; v < end; v++, j += stride, k += 3) {
      const u = source[k], w = source[k + 1], d = source[k + 2]
      data[j] = o[0] + x[0] * u + y[0] * w + z[0] * d
      data[j + 1] = o[1] + x[1] * u + y[1] * w + z[1] * d
      data[j + 2] = o[2] + x[2] * u + y[2] * w + z[2] * d
    }
  }
  function tri(a, b, c) {
    if (building) {
      indices[n++] = a
      indices[n++] = b
      indices[n++] = c
    }
  }
  function surface(rows, segments, point) {
    if (building) {
      const stride = segments >= 28 ? 3 : 2
      for (let row = 0; row < rows - 1; row += 2) {
        const base = v + row * segments
        const next = v + Math.min(row + 2, rows - 1) * segments
        for (let a = 0; a < segments; a += stride) {
          const b = a + stride < segments ? a + stride : 0
          casters.push(base + a, base + b, next + b, base + a, next + b, next + a)
        }
      }
    }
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
    if (!building) return transform(o, x, y, z, 9 * num)
    surface(9, num, (i, h) => {
      const l = ((i - 4) * PI) / 8
      rigid(
        o,
        x,
        y,
        z,
        a * cos(h) * cos(l),
        b * sin(l),
        c * sin(h) * cos(l),
        tint(color, 1),
      )
    })
  }
  function shell(origin, { right, axis, front }, profile, color, fold = 0, num = 32) {
    if (!building) return transform(origin, right, axis, front, profile.length * num)
    surface(profile.length, num, (i, h, j) => {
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
        tint(typeof color === 'function' ? color(i, j) : color, f),
      )
    })
  }
  function face({ head, root }) {
    const { right: x, axis: y, front: z } = head
    if (building) {
      for (let k = 0; k < points.length; k += 3) {
        vertex(
          at(root, x, y, z, headLocal[k], headLocal[k + 1], headLocal[k + 2]),
          [colors[k] / 155 + 0.11, colors[k + 1] / 165 + 0.06, colors[k + 2] / 175 + 0.045],
        )
      }
      indices.set(faces)
      n = faces.length
      // Cluster only for shadow casting. Keep the detailed face for the camera.
      const cells = new Map()
      const proxy = new Uint16Array(count)
      for (let i = 0; i < count; i++) {
        const k = i * 3
        const cell =
          Math.round(points[k] / 145) +
          Math.round(points[k + 1] / 145) * 1024 +
          Math.round(points[k + 2] / 145) * 1048576
        if (!cells.has(cell)) cells.set(cell, i)
        proxy[i] = cells.get(cell)
      }
      for (let i = 0; i < n; i += 3) {
        const a = proxy[faces[i]],
          b = proxy[faces[i + 1]],
          c = proxy[faces[i + 2]]
        if (a !== b && b !== c && a !== c) casters.push(a, b, c)
      }
    } else transform(root, x, y, z, count, headLocal)
    for (const s of [-1, 1]) {
      const eye = at(root, x, y, z, s * 3, 3.2, 8.1)
      oval(eye, x, y, z, 1.29, 1.28, 1.29, 0xdfc5ae)
      oval(add(eye, z, 1.21), x, y, z, 0.69, 0.72, 0.16, 0x1b100d)
      oval(at(eye, x, y, z, 0.2 * s, 1.27, 1.36), x, y, z, 2.02, 0.31, 0.31, 0x2e1b18)
    }
    finish = 18
    if (building) ranges.cap = [v * stride]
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
      (i, j) =>
        j >= 29 && j <= 34 && i > 0 && i < 4
          ? j === 31 && i === 2
            ? white
            : ink
          : j % 2
            ? red
            : 0xa92416,
      0,
      88,
    )
    if (building) ranges.cap[1] = v * stride
  }
  // Use a stable bending plane from hip to foot, including deep knee folds.
  // Store circumferential ripples and hem offsets once on the fixed mesh.
  // Both trouser legs start on the same front-to-back seam. Each outer arc
  // goes around half the belt. The inner arc closes under the pelvis.
  function trouserTop(waist, hips, sign, fold) {
    const seam = []
    for (let j = 0; j < 36; j++) {
      const step = sign === 1 ? Math.min(j, 36 - j) : Math.abs(j - 18)
      const belt = (Math.min(1, step / 11) * PI) / 2
      const rise = (Math.max(0, (step - 11) / 7) * PI) / 2
      const side = j < 18 ? 1 : -1
      seam.push(
        at(
          waist,
          hips.right,
          hips.axis,
          hips.front,
          step >= 11 ? 0 : sign * 17.2 * cos(belt),
          -11.5 + (23.5 - 7.5 * fold) * sin(rise),
          side * sin(belt) * cos(rise) * (side > 0 ? 12.1 : 13.5 - 1.1 * fold),
        ),
      )
    }
    return seam
  }
  function limb(a, b, c, leg, sign, p, fold) {
    const top = leg ? trouserTop(p.waist, p.hips, sign, fold) : null
    const first = unit(sub(b, a))
    const second = unit(sub(c, b))
    const x = scale(unit(cross(first, second)), leg ? -1 : sign)
    const flex = 1 - dot(first, second)
    const steps = leg ? 56 : 40
    const segments = leg ? 36 : 28
    // Relaxed thigh, knee, calf and stacked trouser cuff, or underlying arm.
    const widths = leg
      ? [11.5, 12.1, 12.6, 11.8, 10.9, 10.1, 9.7, 9.2, 9.3, 9.7, 8.9, 8.0, 7.75, 6.9, 4.8]
      : [7, 7.1, 6.5, 6.7, 5.64, 4.14, 5.12, 4.7, 3.87, 3.09, 2.68]
    let origin, z, axis, r
    function orient(i, t) {
      const joint = smooth((t - 0.38) / 0.24)
      axis = unit(mix(first, second, joint))
      z = cross(x, axis)
      origin = mix(add(b, sub(b, a), 2 * t - 1), add(b, sub(c, b), 2 * t - 1), joint)
      if (!leg && i < 4) origin = add(origin, first, (i - 4) * 1.95)
    }
    // The first twelve trouser rings follow the moving pelvis seam.
    // All other rings only need the local shape and the flex at this joint.
    function updateRing() {
      const end = v + segments
      for (let j = v * stride, k = v * 3; v < end; v++, j += stride, k += 3) {
        const f = 1 + flex * wrinkles[v]
        const u = local[k] * f, w = local[k + 1], d = local[k + 2] * f
        data[j] = origin[0] + x[0] * u + axis[0] * w + z[0] * d
        const height = origin[1] + x[1] * u + axis[1] * w + z[1] * d
        data[j + 1] = leg ? height : Math.max(0.16, height)
        data[j + 2] = origin[2] + x[2] * u + axis[2] * w + z[2] * d
      }
    }
    const flexible = leg ? 12 : 0
    surface(building ? steps + 1 : flexible, segments, (i, h, j) => {
      const t = i / steps
      if (!j) {
        orient(i, t)
        if (building) {
          const m = Math.min(widths.length - 2, Math.floor(i / 4))
          r = widths[m] + (widths[m + 1] - widths[m]) * (i / 4 - m)
          if (!leg && i < 4) r *= Math.sqrt(1 - (1 - i / 4) ** 2)
        }
      }
      const k = v * 3
      let color
      if (building) {
        const u = cos(h) * sign,
          q = sin(h)
        const knee = Math.exp(-((t - 0.51) ** 2) / 0.012)
        const cuff = i >= steps - 3
        const fold =
          leg && !cuff
            ? 0.049 * cos(h * 6 + t * 8 + sign) +
              0.035 * cos(3 * h - t * 10) +
              (0.017 + 0.048 * knee + 0.045 * smooth((t - 0.65) / 0.24)) *
                sin(i * 1.29 + 3 * q + 2.2 * cos(3 * h + t * 17 + sign)) +
              0.037 * sin(0.73 * i - 3 * h + q + 1.4 * sin(0.34 * i + 3 * h))
            : 0
        const muscle = Math.sin(PI * smooth((i - 17) / 20)) ** 2
        const contour = leg ? 1 : 1 + (0.08 * sin(3 * h + t * 8) + 0.048 * cos(5 * h)) * muscle
        const pocket = leg && u > 0.79 && i >= 10 && i <= 21
        const seam = leg && u > 0.99 && !pocket && !cuff
        const band = !leg && (sign < 0 ? i >= 35 && i <= 38 : i === 37)
        const radius =
          r * (1 + fold) * contour +
          (pocket ? (i === 12 ? 1.8 : 0.85) : 0) +
          (band ? 0.68 : 0) +
          (seam ? 0.3 : 0)
        local[k] = radius * cos(h)
        local[k + 1] = leg ? 1.55 * q * sin(i * 0.43 + sign) + 0.55 * sin(4 * h) : 0
        local[k + 2] = radius * q * (leg ? 1.06 : 1 + 0.09 * sin(t * 3 * PI))
        wrinkles[v] =
          knee * (leg ? (0.072 * sin(i * 1.7 + 2 * u) - 0.055) * (1 - q) : -0.058 * (1 + sign * q))
        let shade = leg ? denim : skin
        if (pocket) shade = i === 13 ? 0x101720 : i < 13 ? 0x404959 : 0x343c4d
        if (leg && u < -0.97 && !cuff) shade = 0x292d38
        if (leg && i === 22 && q > 0 && u > 0) shade = 0x303642
        if (seam) shade = 0x4e5360
        if (leg && cuff) shade = ink
        if (band) shade = sign > 0 ? 0x302629 : i === 36 ? 0xede4cf : 0x1c2026
        const occlusion = leg
          ? 0.72 + 0.28 * smooth(i / 5) - 0.09 * (1 - smooth(i / 14)) * (1 - u)
          : 0.48 + 0.52 * smooth((i - 13) / 5)
        color = tint(shade, occlusion * (1 + 1.7 * fold) * (i === steps - 4 ? 0.76 : 1))
        finish = leg ? 27 : band ? 22 : 118
      }
      const f = 1 + flex * wrinkles[v]
      let point = at(origin, x, axis, z, local[k] * f, local[k + 1], local[k + 2] * f)
      if (i < flexible) {
        const t = i / flexible
        const anchor = top[j]
        const ctrl = add(anchor, sub(anchor, p.waist), 0.21 - 0.15 * fold)
        point = mix(add(ctrl, p.hips.axis, 6), point, t)
        point = mix(anchor, point, 1 - (1 - t) ** 2)
      }
      if (!leg) point[1] = Math.max(0.16, point[1])
      vertex(point, color)
    })
    if (!building) {
      for (let i = flexible; i <= steps; i++) {
        orient(i, i / steps)
        updateRing()
      }
    }
    if (leg) return

    // Separate open sleeve. Its rolled hem casts a shadow over the biceps.
    finish = 39
    const profile = [
      [-9, 0.2],
      [-8.5, 5.4],
      [-6, 8.7],
      [-3, 11.1],
      [0, 11.5],
      [3, 11.1],
      [6, 10],
      [9, 10.5],
      [12, 9.6],
      [14, 9.9],
      [16, 9.7],
      [18, 9.9],
      [19.3, 10.1],
      [20, 10.1],
      [20.4, 9.6],
      [18, 8.2],
      [16, 6],
    ]
    const front = cross(x, first)
    if (!building) return transform(a, x, first, front, profile.length * 32)
    surface(profile.length, 32, (i, h) => {
      const [d, radius] = profile[i]
      const f =
        1 +
        0.063 * sin(6 * h + 0.13 * d + sign) +
        0.054 * sin(h * 3 - i * 0.64) +
        0.025 * cos(h * 4 + i * 1.3)
      const shade = i > 13 ? 0x625c53 : i === 12 ? 0x9b9184 : i === 11 ? 0xd1cabe : white
      rigid(
        a,
        x,
        first,
        front,
        radius * f * cos(h),
        d + sin(h * 2 + 0.1 * d),
        radius * f * sin(h),
        tint(shade, f * (i < 4 ? 0.95 : 1)),
      )
    })
  }
  function hand({ wrist: o, fingers: z, sign: s, support = 0 }) {
    const start = v * stride
    const x = unit(cross(up, z)),
      y = cross(z, x)
    // The thumb stays on the same side of the forearm throughout lift.
    oval(o, x, y, z, 2.98, 2.7, 3.5, skin)
    oval(at(o, x, y, z, 0, -0.24, 4.9), x, y, z, 4.55, 2.76, 5.95, skin)
    oval(at(o, x, y, z, 2.3 * s, -1.1, 4 - 2 * support), x, y, z, 2.45, 1.9, 4.6, skin)
    const load = 1 - smooth((o[1] - 3 - 3 * support) / 12)
    for (let j = 0; j < 4; j++) {
      const k = (1.5 - j) * s
      const len = [7.6, 8.4, 7.7, 6.1][j]
      const base = at(o, x, y, z, k * 2.06, 0, 8.0 - Math.abs(k) * 0.45)
      const finger = unit(add(z, x, k * (0.055 + 0.13 * load + 0.23 * support)))
      const lateral = cross(y, finger)
      if (!building) {
        for (let i = 0; i < 8; i++) {
          const curl = (1 - load) * (i / 7) ** 2 * (2.2 + j * 0.52)
          transform(add(base, y, -curl), lateral, y, finger, 8)
        }
        continue
      }
      surface(8, 8, (i, h) => {
        // Uncurl from the knuckles as the heel of the hand takes weight.
        const curl = (1 - load) * (i / 7) ** 2 * (2.2 + j * 0.52)
        const joint = add(base, y, -curl)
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
    const thumbStart = v * stride
    const open = Math.atan(0.85)
    const angle = open + (0.75 * PI - open) * support
    const thumb = support
      ? add(scale(z, cos(angle)), x, s * sin(angle))
      : unit(add(z, x, s * 0.85))
    // The lowest ring of the tilted thumb is one step below the equator.
    const slope = (3 - 1.5 * sin(PI / 8)) / (5.5 * cos(PI / 8))
    oval(
      at(o, x, y, z, s * (4.9 + 1.2 * support), -1.5 - 1.5 * support, 6.3 - 9 * support),
      mix(x, cross(y, thumb), support),
      y,
      add(thumb, y, -slope * support),
      1.45,
      1.5,
      5.5,
      skin,
    )
    if (support) {
      // Arch the palm between the raised wrist and the pads. The thumb
      // already slopes to the floor. Discard sub-ulp contact errors.
      for (let i = start; i < v * stride; i += stride) {
        if (i < thumbStart) {
          const d = Math.hypot(data[i] - o[0], data[i + 2] - o[2])
          data[i + 1] -= 3 * support * smooth((d - 2) / 8)
        }
        data[i + 1] = Math.max(0, data[i + 1])
      }
    }
  }
  function shoe({ ankle: o, shin, toe }) {
    const x = unit(cross(shin, toe)),
      y = cross(toe, x)
    const axes = { right: x, axis: y, front: toe }
    shell(
      o,
      axes,
      [
        [-6.7, 4.7, 5.1],
        [-6.2, 5.25, 5.9],
        [-5.4, 5.5, 6.4],
        [-4, 5.7, 6.7],
      ],
      (i) => (i < 2 ? ink : 0xd9d1c2),
    )
    shell(
      o,
      axes,
      [
        [-6, 4.9, 6.3],
        [-3, 5.7, 7.4],
        [-1.3, 5.65, 9.1, 2.2],
        [0, 5.9, 11.1, 3.5],
        [2, 5.9, 12, 4],
        [4, 6.15, 13.5, 5.35],
        [6, 6.2, 13.6, 5.38],
        [6.4, 6.3, 13.7, 5.4],
        [7, 6.36, 13.7, 5.4],
        [9, 6.3, 13.7, 5.4],
        [9.6, 6, 13, 5.4],
        [9.7, 0, 0],
      ],
      (i, j) =>
        i >= 10
          ? ink
          : i === 6
            ? 0x63594b
            : i > 6
              ? white
              : j < 3 || (j > 13 && j < 19)
                ? i === 3
                  ? 0x29282c
                  : i < 3
                    ? red
                    : 0xd3c9bc
                : i < 3
                  ? 0xebe4d6
                  : white,
    )
    for (const side of [-1, 1]) {
      const panel = unit(add(toe, y, 0.39))
      oval(at(o, x, y, toe, 5.85 * side, 2.75, 5.6), x, y, panel, 0.45, 1.18, 5.7, ink)
      oval(at(o, x, y, toe, 6.1 * side, 3.25, 5), x, y, panel, 0.31, 0.52, 4.8, red)
    }
    const slope = unit(add(toe, y, 0.51))
    oval(at(o, x, y, toe, 0, -1.56, 9.4), x, y, slope, 3.87, 1.55, 6.3, 0x38343a)
    for (let i = 0; i < 5; i++) {
      const lace = unit(add(x, slope, i % 2 ? 0.18 : -0.18))
      oval(
        at(o, x, y, toe, 0, -4.8 + i * 1.06, 5 + i * 2.12),
        lace,
        y,
        toe,
        4.1 - i * 0.14,
        0.56,
        0.51,
        0xf6efdd,
        8,
      )
    }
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
  function body(p, fold) {
    const { chest, hips, root, shoulders, waist } = p
    finish = 119
    oval(mix(root, shoulders, 0.77), chest.right, chest.axis, chest.front, 6.5, 10, 6.6, 0x813f28)
    finish = 27
    shell(
      waist,
      hips,
      [
        [-18, 14.5, 10.2],
        [-15, 15.5, 10.9],
        [-12, 16.6, 12.0],
        [-10.5, 17.1, 12.5],
        [-9.8, 17.4, 12.7],
        [-8, 16.5, 12.2],
        [-5, 12.0, 9.0],
      ],
      (i) => (i === 3 ? 0x39383a : 0x1d1d23),
      0,
      40,
    )
    // The seat fills the back of the garment as both thighs fold to land.
    // Scale the frame rather than the cached cross-sections.
    shell(
      add(waist, hips.axis, -4 * (1 - fold)),
      {
        right: scale(hips.right, 0.72 + 0.28 * fold),
        front: scale(hips.front, 0.68 + 0.32 * fold),
        axis: scale(hips.axis, 0.55 + 0.45 * fold),
      },
      [
        [-9, 13, 9],
        [-8, 17.2, 12.4],
        [-5, 18.1, 13.5, -0.5],
        [0, 18.6, 13.7, -0.8],
        [4, 18.2, 12.9, -1.2],
        [8, 15.8, 10.8, -1.5],
        [11, 11, 6.9, -1.3],
        [12.5, 5, 3, -1],
        [13, 0.1, 0.1, -1],
      ],
      0x343e4c,
      0,
      40,
    )
    finish = 34
    // Knit gathers at the ribcage when inverted. Let the hem hang at an angle
    // across the belt and carry the screen print with the twist of the cloth.
    let axis, x, z, upAxis
    function shirtFrame(t) {
      const w = smooth(t)
      axis = mix(add(shoulders, chest.axis, 52 * t), add(waist, hips.axis, 52 * (t - 1)), w)
      x = unit(mix(chest.right, hips.right, w))
      z = unit(mix(chest.front, hips.front, w))
      upAxis = unit(mix(chest.axis, hips.axis, w))
    }
    if (!building) {
      for (let i = 0; i < 45; i++) {
        shirtFrame((i - 6) / 46)
        transform(axis, x, upAxis, z, 52)
      }
      return
    }
    surface(45, 52, (i, h, j) => {
      const t = (i - 6) / 46
      if (!j) shirtFrame(t)
      const k = v * 3
      const u = cos(h),
        q = sin(h)
      const collar = i < 4
      const hem = i >= 40
      const pinch = smooth((i - 20) / 18)
      const width = 23.5 - 3.5 * pinch - 2.15 * sin(PI * t)
      const depth = 14.3 + 0.75 * sin(PI * t) - 0.08 * pinch
      const fold = collar
        ? 0
        : 0.034 * sin(h * 7 + 3 * t) +
          0.026 * cos(h * 10 - 4 * t) +
          (0.009 + 0.026 * pinch + 0.021 * u ** 2) *
            sin(0.89 * i + 3 * u + 1.3 * sin(h * 3.0 - i * 0.17) + 1.1 * cos(5 * h + i * 0.31)) +
          0.027 * sin(h * 3 - 0.37 * i + q * 2 + 0.6 * sin(i * 0.5 + h))
      const f =
        (1 + fold) *
        (i < 8
          ? [0.34, 0.39, 0.4, 0.52, 0.76, 0.89, 0.95, 1.0][i]
          : i > 39
            ? [0.97, 1, 1.015, 0.97, 0.78][i - 40]
            : 1)
      local[k] = width * f * u
      local[k + 1] =
        1.5 * sin(2 * h + t * 3) * Math.min(1, i / 8) +
        (i < 13 ? (1.5 * q - 2.5) * (1 - smooth((i - 4) / 9)) : 0) +
        pinch * (1.4 * u - (hem ? (i - 40) * 0.4 : 0))
      local[k + 2] = (depth + (hem ? 0.45 : 0)) * f * q
      printUV[2 * v] = 0.5 - 0.86 * u
      printUV[2 * v + 1] = q > 0 ? (i - 10) / 21 : -1
      const shade = i < 3 ? ink : i === 40 ? 0xb8b2a9 : i === 44 ? 0x8a8173 : white
      const color = tint(shade, (1 + fold * 1.45) * (1 - 0.17 * u * u))
      vertex(at(axis, x, upAxis, z, local[k], local[k + 1], local[k + 2]), color)
    })
  }
  function normals() {
    for (let i = 0; i < v * stride; i += stride) data[i + 3] = data[i + 4] = data[i + 5] = 0
    for (let i = 0; i < n; i += 3) {
      const a = indices[i] * stride,
        b = indices[i + 1] * stride,
        c = indices[i + 2] * stride
      const x = data[b] - data[a],
        y = data[b + 1] - data[a + 1],
        z = data[b + 2] - data[a + 2]
      const u = data[c] - data[a],
        w = data[c + 1] - data[a + 1],
        q = data[c + 2] - data[a + 2]
      const nx = y * q - z * w, ny = z * u - x * q, nz = x * w - y * u
      // Preserve the original accumulation order, including shared edges.
      data[a + 3] += nx
      data[a + 4] += ny
      data[a + 5] += nz
      data[b + 3] += nx
      data[b + 4] += ny
      data[b + 5] += nz
      data[c + 3] += nx
      data[c + 4] += ny
      data[c + 5] += nz
    }
  }
  return (p) => {
    v = 0
    finish = 117
    face(p)
    if (p.freeHead !== 1) {
      let low = Infinity
      for (let i = count * stride + 1; i < v * stride; i += stride) low = Math.min(low, data[i])
      for (let i = 1; i < v * stride; i += stride) data[i] -= (low - (p.root[1] - 10)) * (1 - (p.freeHead ?? 0))
    }
    // In a deep fold the back of the trousers follows the pelvis. Keep the
    // shared inner seam tucked into the seat instead of stretching it upward.
    const fold = smooth((0.94 - p.hips.axis[1]) / 0.24)
    body(p, fold)
    for (const l of p.limbs) {
      const hipStart = v * stride
      limb(l.hip, l.knee, l.ankle, true, l.sign, p, fold)
      if (building) ranges['leg' + l.sign] = [hipStart, v * stride]
      limb(l.shoulder, l.elbow, l.wrist, false, l.sign)
      const start = v * stride
      finish = 120
      hand(l)
      const sole = v * stride
      finish = 208
      shoe(l)
      if (building) ranges['hand' + l.sign] = [start, sole]
      if (building) ranges['shoe' + l.sign] = [sole, v * stride]
    }
    normals()
    if (building) {
      mesh = {
        shadowIndices: new Uint16Array(casters),
        ranges,
        stride,
        colors: paint?.subarray(0, v * 3),
        printUV: printUV.subarray(0, v * 2),
        gloss: gloss.subarray(0, v),
        vertices: data.subarray(0, v * stride),
        indices: indices.subarray(0, n),
      }
      casters.length = 0
      building = false
    }
    return mesh
  }
}
