export function swipe({ width, dx, dy, duration }) {
  const d = Math.abs(dx)
  if (d < width * 0.12 || d < Math.abs(dy) * 1.5 || duration <= 0 || duration > 0.8)
    return { direction: 0, speed: 0 }
  return { direction: Math.sign(dx), speed: 0.8 + 0.4 * Math.min(4, d / width / duration) }
}

export function coast(state, dt) {
  const s = state.speed
  const t = Math.min(dt, (1 / 0.6 - 1 / s) / 0.07)
  state.turns += Math.log1p(0.07 * s * t) / 0.07 + 0.6 * (dt - t)
  state.speed = Math.max(0.6, s / (1 + 0.07 * s * t))
}

export function curve(s) {
  const interpolate = (a, b, c) =>
    s < 1.8 ? a + ((b - a) * (s - 0.6)) / 1.2 : b + ((c - b) * (s - 1.8)) / 1.8
  const greatGap = s >= 3.6 ? 0.75 + 1.8 / s : interpolate(0.65, 1.8, 1.25)
  return {
    greatGap,
    niceGap: 0.75 * greatGap,
    window: s >= 3.6 ? 0.4 + 0.72 / s : interpolate(1.1, 0.95, 0.6),
    innerRadius: s >= 3.6 ? 24 : interpolate(33, 30, 24),
    outerRadius: s >= 3.6 ? 40 : interpolate(52, 48, 40),
  }
}
export function center({ side, lower, outerRadius: r }, { width, height }) {
  return {
    x: width * (side > 0 ? 0.24 : 0.76),
    y: Math.max(r, Math.min(height - r, height * (lower ? 0.69 : 0.33))),
  }
}
export function grade({ innerRadius, outerRadius }, distance) {
  return distance <= innerRadius ? 'great' : distance <= outerRadius ? 'NICE' : 'bad'
}
function choice() {
  return [Math.random() < 0.5 ? 'left' : 'right', Math.random() < 0.5 ? 'upper' : 'lower']
}

export class Round {
  constructor({ speed, direction }, choose = choice) {
    Object.assign(this, {
      speed,
      direction,
      choose,
      time: 0,
      turns: 0,
      next: 1.2,
      mark: null,
      counts: { great: 0, NICE: 0, bad: 0 },
      judgment: null,
      boosts: [],
      end: null,
    })
  }
  get score() {
    return Math.floor(this.turns)
  }
  get lean() {
    const m = this.mark
    return m ? m.side * (18 - (14 * Math.max(0, m.deadline - this.time)) / m.window) : 0
  }
  // Rendering may run ahead of queued pointer events. Project only from
  // the last input and reuse the same random choice until this mark is consumed.
  preview(to) {
    const view = Object.assign(Object.create(Round.prototype), this, {
      counts: { ...this.counts },
      mark: this.mark && { ...this.mark },
      choose: () => (this.pendingChoice ??= this.choose()),
    })
    view.advance(to)
    return view
  }
  // Sample the in-flight correction, including an immediate second tap.
  inclination(fall = 0) {
    const ease = (t) => {
      const u = Math.min(1, Math.max(0, t))
      return u * u * (3 - 2 * u)
    }
    const tilt = this.lean * ease((this.time - this.mark.at) / 0.07)
    if (!this.mark.misses) return tilt
    const j = this.judgment
    return j.lean + (tilt - j.lean) * ease((this.time - j.at + fall) / 0.08)
  }
  judge(word) {
    this.counts[word]++
    this.judgment = { word, at: this.time, lean: this.inclination() }
  }
  finish() {
    if (!this.mark.misses) this.judge('bad')
    this.end = Object.freeze({ at: this.time, score: this.score, ...this.counts })
  }
  advance(to, input, stage) {
    if (this.end || to < this.time) return
    while (true) {
      const boundary = this.mark?.deadline ?? this.next
      const until = Math.min(to, boundary)
      coast(this, until - this.time)
      this.time = until
      if (to < boundary) break
      if (this.mark) return this.finish()
      const [tilt, height] = this.pendingChoice ?? this.choose()
      this.pendingChoice = null
      // A queued earlier boost can change motion but cannot replace a published target.
      const params = this.published ?? curve(this.speed)
      this.published = null
      this.mark = {
        ...params,
        side: tilt === 'right' ? 1 : -1,
        lower: height === 'lower',
        at: until,
        deadline: until + params.window,
        misses: 0,
      }
    }
    if (input?.action === 'boost') {
      this.speed += 0.35
      this.boosts = this.boosts.filter((t) => to - t < 0.4)
      this.boosts.push(to)
    }
    if (input?.action === 'tap' && this.mark) {
      const m = this.mark
      const { x, y } = center(m, stage)
      const word = grade(m, Math.hypot(input.x - x, input.y - y))
      this.judge(word)
      if (word === 'bad') {
        m.misses++
        m.deadline -= m.window / 2
        if (m.deadline <= to) this.finish()
      } else {
        const gaps = curve(this.speed)
        this.next = to + (word === 'great' ? gaps.greatGap : gaps.niceGap)
        this.mark = null
      }
    }
  }
}
