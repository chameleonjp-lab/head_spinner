import { center } from './game.js'
import { palette, venueIndex } from './venue.js'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const seed = (i) => (i * 0.61803398875) % 1
const tau = Math.PI * 2
function layer(canvas) {
  const g = canvas.getContext('2d')
  return (active) => {
    const hidden = !active || !g
    if (canvas.hidden !== hidden) canvas.hidden = hidden
    if (canvas.hidden) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      r = Math.min(1.5, devicePixelRatio)
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
      canvas.width = Math.round(w * r)
      canvas.height = Math.round(h * r)
    }
    g.setTransform(r, 0, 0, r, 0, 0)
    g.clearRect(0, 0, w, h)
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = 1
    return g
  }
}

// Analytic trajectories sampled from the last exact crossing. No timers,
// frame-count dependence or particle queues survive a restart.
export function sparks(canvas) {
  const clear = layer(canvas)
  const fog = makeSmoke()
  return (round, fast) => {
    const age = round && round.time - round.milestoneAt
    const smoke = round?.spins > 300
    const burst = age >= 0 && age < (reduced.matches ? 0.2 : 0.59)
    const g = clear(round && !round.end && (burst || smoke))
    if (!g) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    g.translate(w / 2, h * 0.88)
    const scale = Math.min(w, h) / 400
    g.scale(scale, scale)
    const tint = palette[venueIndex(round.spins)]
    if (smoke) fog(g, w / scale, tint, reduced.matches ? 0 : round.time, fast)
    if (!burst) return
    const level = Math.floor(round.spins / 10)
    const t = reduced.matches ? 0.086 : age,
      strength = Math.min(1, level / 40)
    const colors = ['#ffaf46', '#fff6c1', tint]
    const energy = 270 + Math.min(round.burstSpeed, 20) * 10 + strength * 95
    g.lineCap = 'round'
    for (let i = 0; i < Math.min(fast ? 52 : 104, 22 + level * 3); i++) {
      const v = seed(i * 23 + level)
      const a = i * 2.4 + level + round.direction * (1 - Math.exp(-7 * t)) * 1.3
      const d = energy * (0.42 + v) * (1 - Math.exp(-2 * t)) * 0.5
      const z = d * Math.sin(a),
        depth = 600 / (600 - z)
      const x = d * Math.cos(a) * depth,
        lift = energy * (0.26 + seed(i * 7)) * 0.82
      const height = lift * t - 650 * t * t
      if (height < 0) continue
      const y = (0.145 * z - height) * depth
      g.strokeStyle = colors[i % 3]
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x - Math.cos(a) * 6 * depth, y + (lift - 1300 * t) * 0.016)
      for (const glow of [true, false]) {
        g.globalAlpha = (1 - t / 0.59) * (glow ? 0.21 : 0.98)
        g.lineWidth = (glow ? 8 : 1 + v * 2) * depth
        g.stroke()
      }
    }
  }
}

// Reuse small, feathered plumes. Vary their spin, drift, stretch and phase
// independently so a source never draws the same silhouette twice in a row.
function makeSmoke() {
  let previous, sprites
  function plume(color, index) {
    const image = document.createElement('canvas')
    image.width = image.height = 128
    const brush = image.getContext('2d')
    for (let i = 0; i < 48; i++) {
      const a = i * 2.4 + index,
        d = 32 * seed(i * 13 + index)
      const x = 64 + Math.cos(a) * d,
        y = 64 + Math.sin(a) * d,
        r = 7 + 21 * seed(i * 19 + index)
      const cloud = brush.createRadialGradient(x, y, 0, x, y, r)
      cloud.addColorStop(0, i % 4 ? color : '#d2dcec')
      cloud.addColorStop(1, 'transparent')
      brush.globalAlpha = 0.35
      brush.fillStyle = cloud
      brush.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    return image
  }
  return (g, w, tint, t, fast) => {
    if (tint !== previous) {
      previous = tint
      sprites = [0, 1, 2].map((i) => plume(tint, i))
    }
    for (const s of [-1, 1])
      for (let i = 0; i < (fast ? 12 : 23); i++) {
        const n = t * (0.38 + 0.18 * seed(i + 2)) + seed(i * 31 + s + 2)
        const f = n % 1,
          a = f * 8 + s * i + Math.floor(n) * 3
        const x = s * (w * 0.44 - 24 * f + Math.sin(a) * (7 + 24 * f))
        const y = -f * (112 + 82 * seed(11 * i)) + Math.cos(a) * 12
        const r = 20 + f * (50 + 55 * seed(i * 29))
        g.save()
        g.translate(x, y)
        g.rotate(a * s * 0.68)
        g.globalAlpha = (fast ? 0.38 : 0.24) * Math.sin(Math.PI * f) * (1 - 0.35 * f)
        g.drawImage(sprites[i % 3], -r, -r * 0.65, r * 2, r * 1.3)
        g.restore()
      }
  }
}
// This canvas follows the input arena, which can be taller than the studio.
export function rings(canvas) {
  const clear = layer(canvas)
  return (target, age) => {
    const g = clear(target && age >= 0 && age < 0.43)
    if (!g) return
    const { x, y } = center(target, { width: canvas.clientWidth, height: canvas.clientHeight })
    const f = age / 0.43,
      u = reduced.matches ? 0 : 1 - (1 - f) ** 2
    const r = target.outerRadius * (1 + u * 0.9)
    g.translate(x, y)
    g.rotate(target.side * u * 0.52)
    g.scale(1, Math.cos(u * 1.24))
    g.strokeStyle = '#eeff92'
    g.shadowBlur = 10
    g.shadowColor = '#98ffff'
    g.globalAlpha = 1 - f
    g.lineWidth = 5 - 4 * f
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24
      g.beginPath()
      g.arc(0, 0, r, a, a + 0.25 * (1 - u))
      g.stroke()
      const d = r + u * seed(13 * i) * 64
      g.beginPath()
      g.moveTo(d * Math.cos(a), d * Math.sin(a))
      g.lineTo((d + 8) * Math.cos(a), (d + 8) * Math.sin(a))
      g.stroke()
    }
  }
}
