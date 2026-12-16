export const ROUND_SECONDS = 20
export const BONUS_SECONDS = 5
export const BONUS_SPINS = 100
const drag = 0.07
const minSpeed = 0.6

export function swipe({ width, dx, dy, duration }) {
  const d = Math.abs(dx)
  if (d < width * 0.12 || d < Math.abs(dy) * 1.5 || duration <= 0 || duration > 0.8)
    return { direction: 0, speed: 0 }
  const rate = d / width / duration
  return {
    direction: Math.sign(dx),
    speed: rate <= 4 ? 0.8 + 0.4 * rate : Math.min(6.3, 2.4 + (rate - 4) * 0.7),
  }
}

// Score at exact crossings, even if several turns finish in a single frame.
// Under quadratic drag, speed after n turns is v0 * exp(-drag * n).
function coast(state, dt) {
  const s = state.speed
  const t = Math.min(dt, (1 / minSpeed - 1 / s) / drag)
  const moving = Math.log1p(drag * s * t) / drag
  const turns = state.turns + moving + minSpeed * (dt - t)
  for (let n = state.spins + 1; n <= turns + 1e-9; n++) {
    const distance = n - state.turns
    const speed = Math.max(minSpeed, s * Math.exp(-drag * distance))
    state.score += 100 + Math.round(20 * speed)
    state.spins = n
    if (n % 10 === 0) {
      const elapsed =
        distance <= moving
          ? Math.expm1(drag * distance) / (drag * s)
          : t + (distance - moving) / minSpeed
      state.milestoneAt = state.time + elapsed
      state.burstSpeed = speed
      if (n % 30 === 0) state.cheerAt = state.milestoneAt
      if (n % BONUS_SPINS === 0) {
        state.limit += BONUS_SECONDS
        state.bonusAt = state.milestoneAt
      }
    }
  }
  state.turns = turns
  state.speed = Math.max(minSpeed, s / (1 + drag * s * t))
}

// Subtracting viewport coordinates can round an exact boundary outwards.
// Only absorb sub-pixel numeric rounding, never extend the time window.
const inside = (distance, radius) => distance <= radius + 1e-12

export function tapPoints(mark, distance, time) {
  if (!inside(distance, mark.outerRadius) || time < mark.at || time >= mark.deadline) return 0
  const timing = (mark.deadline - time) / mark.window
  const accuracy = 1 - distance / mark.outerRadius
  return 50 + Math.round(100 * timing) + Math.round(150 * accuracy)
}

export function curve(s) {
  const interpolate = (a, b, c) =>
    s < 1.8 ? a + ((b - a) * (s - 0.6)) / 1.2 : b + ((c - b) * (s - 1.8)) / 1.8
  const greatGap = 0.36 + 3.2 / (1 + s)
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
  return inside(distance, innerRadius) ? 'great' : inside(distance, outerRadius) ? 'NICE' : 'bad'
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
      spins: 0,
      score: 0,
      limit: ROUND_SECONDS,
      bonusAt: -Infinity,
      milestoneAt: -Infinity,
      cheerAt: -Infinity,
      next: 1.2,
      mark: null,
      counts: { great: 0, NICE: 0, bad: 0 },
      judgment: null,
      boosts: [],
      end: null,
    })
  }
  get remaining() {
    return Math.max(0, this.limit - this.time)
  }
  get lean() {
    const m = this.mark
    return m ? m.side * (18 - (14 * Math.max(0, m.deadline - this.time)) / m.window) : 0
  }
  // Rendering may run ahead of queued pointer events. Project only from
  // the last input and reuse the same random choice until this mark is consumed.
  copy() {
    return Object.assign(Object.create(Round.prototype), this, {
      counts: { ...this.counts },
      mark: this.mark && { ...this.mark },
    })
  }
  preview(to) {
    const view = this.copy()
    view.choose = () => (this.pendingChoice ??= this.choose())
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
  judge(word, points = 0) {
    this.counts[word]++
    this.score += points
    this.judgment = { word, points, at: this.time, lean: this.inclination() }
  }
  finish(reason = 'fall') {
    if (reason === 'fall' && !this.mark.misses) this.judge('bad')
    this.end = Object.freeze({
      reason,
      at: this.time,
      score: this.score,
      spins: this.spins,
      ...this.counts,
    })
  }
  advance(to, input, stage) {
    if (this.end || to < this.time) return
    while (true) {
      const boundary = this.mark?.deadline ?? this.next
      const until = Math.min(to, boundary, this.limit)
      coast(this, until - this.time)
      this.time = until
      // A 100th spin exactly at zero still earns its extension.
      if (until >= this.limit) return this.finish('time')
      if (until < to && until < boundary) continue
      if (until < boundary) break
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
        deadline: params.deadline ?? until + params.window,
        misses: 0,
      }
    }
    if (input?.action === 'boost') {
      this.boosts = this.boosts.filter(({ at }) => to - at < 0.4 - 1e-9)
      // A burst of boosts lets a player reach 100 while still making corrections.
      const amount = this.boosts.length ? 0.7 : 0.35
      this.speed += amount
      this.boosts.push({ at: to, amount })
    }
    if (input?.action === 'tap' && this.mark) {
      const m = this.mark
      const { x, y } = center(m, stage)
      const distance = Math.hypot(input.x - x, input.y - y)
      const word = grade(m, distance)
      this.judge(word, tapPoints(m, distance, to))
      if (word === 'great')
        this.judgment.target = { side: m.side, lower: m.lower, outerRadius: m.outerRadius }
      if (word === 'bad') {
        m.misses++
        m.deadline -= m.window / 2
        if (m.deadline - to <= 1e-12) this.finish()
      } else {
        const gaps = curve(this.speed)
        this.next = to + (word === 'great' ? gaps.greatGap : gaps.niceGap)
        this.mark = null
      }
    }
  }
}

// A publication seals the previous choice and schedule. Within one target,
// replay only pure scoring, never DOM, sound, animation or persistence.
export class Contacts {
  constructor(base) {
    this.base = base
    this.events = []
  }
  apply(current, time, input, rect) {
    if (current.end || time < this.base.time || time < current.time - 0.45) return
    // Same-control taps have already received feedback. Only independent
    // controls may cross each other; a tap wins a tie with a boost.
    if (this.events.some((e) => e.input.action === input.action && e.time > time)) return
    const event = { time, input, rect }
    const last = this.events.at(-1)
    if (!last || time > last.time || (time === last.time && input.action === 'boost')) {
      const next = current.copy()
      next.advance(time, input, rect)
      if (input.action === 'boost' && next.end) return
      this.events.push(event)
      return next
    }
    const events = [...this.events, event]
    events.sort(
      (a, b) =>
        a.time - b.time || Number(a.input.action === 'boost') - Number(b.input.action === 'boost'),
    )
    const next = this.base.copy()
    for (const e of events) {
      if (next.end) break
      next.advance(e.time, e.input, e.rect)
    }
    if (input.action === 'boost' && next.end) return
    if (input.action === 'boost') next.judgment = current.judgment
    this.events = events
    return next
  }
}
