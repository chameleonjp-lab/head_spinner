// Keep particles off the target layer. Sampling the simulation clock also
// freezes the burst during pause and avoids allocating per-particle objects.
const colors = ['#e5ff59', '#fffce0', '#62f7ff', '#ff9752', '#ff66bb']
const tau = 2 * Math.PI
const seed = (i) => (i * 0.61803398875) % 1

export function sparks(canvas) {
  const g = canvas.getContext('2d')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  return (round) => {
    const level = Math.floor((round?.spins ?? 0) / 10)
    if (!g || !level || round.end) {
      canvas.hidden = true
      return
    }
    canvas.hidden = false
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const ratio = Math.min(1.5, devicePixelRatio)
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
    }
    g.setTransform(ratio, 0, 0, ratio, (w / 2) * ratio, h * 0.88 * ratio)
    g.clearRect(-w / 2, -h * 0.88, w, h)
    const scale = Math.min(w, h) / 400
    g.scale(scale, scale)
    const age = round.time - round.milestoneAt
    const t = reduce.matches ? 0 : round.time
    const strength = level / (level + 6)
    const palette = Math.min(5, 2 + Math.floor(level / 2))
    const spin = round.direction * t * (2 + 2 * strength)
    g.lineCap = 'round'
    g.globalCompositeOperation = 'lighter'
    // Foreshortened streaks orbit the contact point at floor height.
    for (let i = 0; i < Math.min(110, 12 + 4 * level); i++) {
      const a = spin * (1 + seed(i + 2)) + i * 2.4
      const r = 36 + seed(17 * i + 1) * (60 + strength * 96)
      g.globalAlpha = 0.62 + 0.3 * Math.cos(a)
      g.strokeStyle = colors[i % palette]
      g.lineWidth = 1.4 + seed(i) * 2
      g.beginPath()
      g.ellipse(0, -2, r, r * 0.21, 0, a, a + 0.17 + strength * 0.4)
      g.stroke()
    }
    if (reduce.matches) return
    // A sustained spray, plus a larger ballistic burst at each milestone.
    const burst = age >= 0 && age < 0.88
    const count = Math.min(136, 12 + level * 5)
    for (let i = 0; i < count * (burst ? 2 : 1); i++) {
      const flash = i >= count
      const f = flash ? age / 0.88 : (t * 1.25 + seed(11 * i)) % 1
      const v = seed(i * 23 + 1)
      const a = i * 2.4 + level
      const distance = (flash ? 280 : 180) * (0.4 + v) * f
      const x = Math.cos(a) * (32 + distance)
      const lift = (flash ? 1.55 : 1) * (135 + strength * 335) * (0.55 + seed(i * 7))
      const y = Math.sin(a) * distance * 0.2 - lift * f + 210 * f * f
      const length = (flash ? 0.05 : 0.023) * (0.4 + v)
      g.globalAlpha = (1 - f) * (flash ? 1 : 0.83)
      g.strokeStyle = colors[i % palette]
      g.lineWidth = 1 + v * (flash ? 3 : 2)
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * length * 150, y + (420 * f - lift) * length)
      g.stroke()
    }
  }
}
