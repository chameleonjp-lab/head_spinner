import { started, finished, preserve, reset, labels } from './menu.js'
import {
  playCue,
  prepareCue,
  silence,
  sound,
  prepareMusic,
  playMusic,
  pauseMusic,
  stopMusic,
} from './audio.js'
import {
  Contacts,
  Round,
  swipe,
  center,
  ROUND_SECONDS,
  BONUS_SECONDS,
  BONUS_SPINS,
} from './game.js'
import { stage } from './stage.js'
import { cheers } from './cheer.js'
import { venueIndex, palette } from './venue.js'
import { sparks, rings } from './sparks.js'
import { tier, fitResult } from './result.js'

const $ = (s) => document.querySelector(s)
// Older cached documents have their own independent reload prompt.
if (!document.documentElement.hasAttribute('data-spinner-modules')) {
  document.querySelectorAll('section').forEach(section => { section.hidden = true })
  throw Error('Incompatible document')
}
if (!$('#error').hidden) throw Error('Startup expired')
const arena = $('#arena'),
  marker = $('#mark'),
  judge = $('#judge'),
  boost = $('#boost')
const studio = $('#studio'),
  canvas = $('#studio canvas')
const pop = rings($('#pop'))
const cheer = cheers($('#cheer'))
document.fonts.addEventListener('loadingdone', fitResult)
const effects = sparks($('#sparks'))
const timer = $('#timer'),
  turns = $('#turns'),
  bonus = $('#bonus'),
  points = $('#points')
let targetDrag = 0,
  draw,
  screen,
  round,
  accepted,
  layouts = [],
  controls = [],
  contacts,
  closed,
  announced,
  shownAt,
  landingDelay,
  confirmedAt,
  preserved,
  assisted,
  deferred = [],
  waiting,
  inputFloor,
  endTone,
  timeoutTone,
  paused,
  gesture,
  drag = 0,
  start = 0,
  clock = 0,
  lastFrame = 0
const fingers = new Map()
let boostFinger, balanceFinger, boostReleased = -Infinity
function clearFingers() {
  fingers.clear()
  boostReleased = -Infinity
  boostFinger = balanceFinger = undefined
}
const now = () => performance.now() * 0.001
// DOMHighResTimeStamp, including older Safari's epoch-based events.
const stamp = (e) => (e.timeStamp > 1e12 ? e.timeStamp - performance.timeOrigin : e.timeStamp)
const landscape = () => matchMedia('(orientation:landscape) and (pointer:coarse)').matches
const viewport = window.visualViewport
function fitGame() {
  // Some in-app toolbars resize only the visual viewport. Leave pinch zoom alone.
  const limit = viewport?.scale === 1 && viewport.height > 0 ? Math.floor(viewport.height) + 'px' : ''
  const style = $('#game').style
  if (style.maxHeight === limit) return false
  style.maxHeight = limit
  return true
}
function show(id) {
  screen = id
  effects(null)
  cheer(null)
  pop(null)
  if (id !== 'result') {
    reset()
    silence()
    stopMusic()
  }
  for (const s of document.querySelectorAll('section')) s.hidden = s.id !== id
  window.scrollTo(0, 0)
  clearFingers()
  gesture = null
  targetDrag = drag = 0
  accepted = round = null
  layouts = []
  controls = []
  contacts = closed = null
  announced = null
  confirmedAt = null
  preserved = false
  deferred = []
  landingDelay = 0
  waiting = false
  inputFloor = performance.now()
  endTone = timeoutTone = false
  clock = 0
  paused = false
  $('#paused').hidden = true
  if (id === 'home') {
    $('#hero').append(studio)
    if (draw) $('#play').focus()
  }
  if (id === 'game') {
    fitGame()
    $('#hint').textContent = labels.swipe
    bonus.textContent = '+' + BONUS_SECONDS + ' ' + labels.seconds
    $('#goal').textContent =
      BONUS_SPINS + ' ' + labels.unit + '  →  +' + BONUS_SECONDS + ' ' + labels.seconds
    assisted = false
    $('#keysHelp').hidden = true
    $('#keysMode').setAttribute('aria-expanded', 'false')
    for (const button of document.querySelectorAll('[data-aim]')) {
      const key = button.dataset.aim
      button.setAttribute('aria-label', key.toUpperCase() + ' ' + labels[key])
    }
    arena.prepend(studio)
    prepareMusic()
    if (landscape()) pause()
  }
  paint()
  if (id === 'game' && !paused) $('#standbyHome').focus({ preventScroll: true })
  if (id === 'result') fitResult()
  if (id === 'result') $('#result h2').focus()
}
// Only an unconfirmed timeout waits for in-flight contacts. Scoring always stops at D.
const queueSeconds = 0.45
// Avoid invalidating layout with repeated attributes before measuring input
// targets. Still sample the current rectangles, including after a resize.
function hide(el, value) {
  if (el.hidden !== value) el.hidden = value
}
const standby = $('#standby'), aim = $('#aim'), hint = $('#hint'), goal = $('#goal'), guide = $('#guide')
let markerBounds
function paint(finalFrame = false) {
  if (screen === 'result' || paused || !draw) return
  // Validate the last spin before presenting the result or saving on pagehide.
  const checkpoint = !waiting && !preserved && round?.end?.reason === 'time'
  const view = waiting
    ? Object.assign(Object.create(Round.prototype), round, {
        end: null,
        judgment: accepted.judgment,
      })
    : round
  let rect
  if (screen === 'game') {
    const score = String(round?.score ?? 0)
    const counter = $('#hud output')
    if (counter.textContent !== score) counter.textContent = score
    const count = String(round?.spins ?? 0)
    if (turns.textContent !== count || !round) {
      turns.textContent = count
      turns.nextElementSibling.textContent = labels.spinUnit(+count)
    }
    const scoreUnit = labels.pointUnit(+score)
    if (counter.nextElementSibling.textContent !== scoreUnit)
      counter.nextElementSibling.textContent = scoreUnit
    const remaining = round?.remaining ?? ROUND_SECONDS
    const seconds = (Math.ceil(remaining * 10) / 10).toFixed(1)
    if (timer.textContent !== seconds) {
      timer.textContent = seconds
      timer.parentElement.classList.toggle('urgent', remaining <= 5)
      $('#timeBar').style.transform = `scaleX(${Math.min(1, remaining / ROUND_SECONDS)})`
    }
    hide(bonus, !round || round.time - round.bonusAt > 1.1 || !!view.end)
    hide(boost, !view || !!view.end)
    if (boost.getAttribute('aria-disabled') !== String(waiting))
      boost.setAttribute('aria-disabled', String(waiting))
    hide(standby, !!round)
    hide(aim, !assisted || boost.hidden)
    hide(hint, !!round)
    hide(goal, !!round || !!gesture)
    hide(guide, !!round || !!gesture)
    boost.classList.toggle('aiming', !!view?.mark)
    // Retain the layout for contacts already in the input queue. A fresh
    // touch cannot hit this mark once its deadline has passed.
    marker.classList.toggle('expired', waiting)
    const missed = view?.end?.reason === 'fall' && clock - confirmedAt < 0.2
    marker.classList.toggle('missed', missed)
    const retry = !waiting && !view?.end && !!view?.mark?.misses
    const held = retry && balanceFinger !== undefined
    marker.classList.toggle('retry', retry && !held)
    marker.classList.toggle('held', held)
    const status = waiting
      ? labels.checking
      : view?.end?.reason === 'fall'
        ? labels.fell
        : held
          ? labels.lift
          : retry
            ? labels.retap
            : ''
    const feedback = $('#contactStatus')
    if (feedback.textContent !== status) feedback.textContent = status
    const m = view?.mark,
      j = view?.judgment
    const position = m && !waiting && !view.end ? (m.lower ? 'ad' : 'qe')[m.side > 0 ? 0 : 1] : ''
    const cue = position ? labels[position] + ' ' + position.toUpperCase() : ''
    if ($('#direction').textContent !== cue) $('#direction').textContent = cue
    if (j !== announced) {
      announced = j
      shownAt = clock
      if (j && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        judge.getAnimations().forEach((a) => a.cancel())
        judge.animate([{ scale: '.8' }, { scale: '1.1', offset: 0.34 }, { scale: '1' }], 180)
      }
    }
    const word = waiting
      ? ''
      : view?.end?.reason === 'time'
        ? 'TIME UP'
        : j && (j.word === 'bad' || clock - shownAt < 0.4)
          ? j.word
          : ''
    const message = labels[word] || (!j && m && !waiting ? labels.target : '')
    if (judge.textContent !== message) {
      judge.dataset.grade = word
      judge.textContent = message
    }
    const extra = word && word === j?.word && j.points ? '+' + j.points : ''
    if (points.textContent !== extra) points.textContent = extra
    // A new target must never appear during the last input hold after time is up.
    hide(marker, !m || (!!view.end && !missed) || (waiting && !layouts.length))
    if (!marker.hidden && !missed) {
      rect = arena.getBoundingClientRect()
      const { x, y } = center(m, rect)
      // Position the bounds directly. WebKit rounds percentage translations on odd diameters.
      const tint = palette[venueIndex(view.spins)]
      const last = markerBounds
      if (!last || last.x !== x || last.y !== y || last.tint !== tint ||
          last.outer !== m.outerRadius || last.inner !== m.innerRadius) {
        markerBounds = { x, y, tint, outer: m.outerRadius, inner: m.innerRadius }
        marker.style.setProperty('--tint', tint)
        marker.style.left = x - m.outerRadius + 'px'
        marker.style.top = y - m.outerRadius + 'px'
        marker.style.width = marker.style.height = 2 * m.outerRadius + 'px'
        marker.firstElementChild.style.width = marker.firstElementChild.style.height =
          2 * m.innerRadius + 'px'
      }
      marker.style.setProperty('--arc', Math.max(0, m.deadline - clock) / m.window)
    }
  }
  if (!round) drag += (targetDrag - drag) * 0.55
  try {
    const fast = draw(
      view,
      view ? (waiting || view.end?.reason === 'time' ? view.time : clock - landingDelay) : now(),
      drag,
      screen === 'home',
      finalFrame || checkpoint,
    )
    if (screen === 'game') {
      effects(view, fast)
      cheer(view)
      pop(!view?.end && view?.judgment?.target, clock - shownAt)
    }
    const at = performance.now()
    // Hiding the swipe hint can move the button on compact screens.
    if (screen === 'game' && !boost.hidden) rememberControls(at, rect)
    if (rect) {
      const last = layouts.at(-1)?.rect
      if (!last) {
        if (at >= start + view.mark.deadline * 1000) return interrupt()
        // 150ms response plus 50ms (one 30Hz frame and scheduling margin).
        // Only the first presentation can change D; never reset the round clock.
        const m = view.mark
        m.visible = (at - start) / 1000
        m.deadline = Math.max(m.deadline, m.visible + 0.2)
        if (accepted.mark) Object.assign(accepted.mark, m)
        else accepted.published = { ...m }
        contacts = new Contacts(accepted)
        marker.style.setProperty('--arc', (m.deadline - m.visible) / m.window)
        sound('tilt')
      }
      if (!last || ['width', 'height', 'left', 'top'].some((k) => last[k] !== rect[k]))
        layouts.push({ at, rect })
    }
  } catch {
    return fail('graphics')
  }
  if (checkpoint && round && !paused) {
    preserved = true
    preserve(round.end)
  }
}
function interrupt() {
  show('game')
  $('#hint').textContent = labels.interrupted
}
function advance() {
  if (!accepted || paused) return
  clock = Math.max(accepted.time, (performance.now() - start) / 1000)
  round = accepted.preview(clock)
  waiting = false
  if (!round.end) return
  if (round.end.reason === 'fall' && !layouts.length) return interrupt()
  if (!accepted.end) {
    if (performance.now() < start + round.end.at * 1000 + queueSeconds * 1000) {
      waiting = true
      return
    }
    accepted = round
    deferred = []
    landingDelay = queueSeconds
  }
  if (confirmedAt == null) {
    confirmedAt = clock
    prepareCue(tier(round.end))
  }
  stopMusic()
  if (round.end.reason === 'fall' && !round.mark.misses && !timeoutTone) {
    sound('bad')
    timeoutTone = true
  }
  if (!endTone && (round.end.reason === 'time' || clock - round.end.at - landingDelay >= 0.34)) {
    sound('end')
    endTone = true
  }
}
function rememberControls(at, rect = arena.getBoundingClientRect()) {
  const pad = boost.getBoundingClientRect()
  const last = controls.at(-1)
  const changed = (a, b) => ['width', 'height', 'top', 'left'].some((k) => a[k] !== b[k])
  if (!last || changed(last.rect, rect) || changed(last.pad, pad))
    controls.push({
      at: last ? at : inputFloor,
      rect,
      pad,
      radius: parseFloat(getComputedStyle(boost).borderTopLeftRadius),
    })
}
function region({ rect, pad, radius }, x, y) {
  const inside = (r) => x >= r.left && x < r.left + r.width && y >= r.top && y < r.top + r.height
  if (inside(pad)) {
    const dx = Math.max(pad.left + radius - x, 0, x - pad.right + radius)
    const dy = Math.max(pad.top + radius - y, 0, y - pad.bottom + radius)
    return Math.hypot(dx, dy) <= radius ? 'boost' : 'margin'
  }
  if (!inside(rect)) return 'margin'
  // Protect half a button height, capped below the lowest possible target.
  const bottom = rect.top + Math.min(rect.height, Math.max(104, rect.height * 0.69 + 52))
  return y < Math.max(bottom, pad.top - pad.height / 2) ? 'tap' : 'margin'
}
function contact(ms, input) {
  if (ms < inputFloor || accepted.end) return 'closed'
  const time = (ms - start) / 1000
  const received = input.received ?? performance.now()
  // Reproject from accepted contacts, even when rAF has stopped. A crossing
  // exactly at zero is resolved by coast() before checking either deadline.
  const view = accepted.preview((received - start) / 1000)
  const target = start + (view.mark?.deadline ?? Infinity) * 1000
  const limit = start + view.limit * 1000
  const deadline = Math.min(target, limit)
  if (received >= deadline + queueSeconds * 1000 || ms >= target) {
    advance()
    return 'expired'
  }
  if (closed && ms >= closed.deadline && ms < closed.until) return 'pending'
  if (ms >= limit) {
    // A pre-limit boost may still be in transit. Keep the original timestamps
    // and screen coordinates, without emitting feedback or committing an end.
    // Reserve the first finger while the post-limit press is undecided.
    // A released pointer ID may already belong to another contact.
    if (deferred.some(e => e.input.action === input.action &&
        fingers.get(e.input.pointerId) === e.ms)) return 'pending'
    deferred.push({ ms, input: { ...input, received } })
    advance()
    return 'pending'
  }
  let rect
  if (input.action === 'tap') {
    rect = layouts.findLast((layout) => layout.at <= ms)?.rect
    if (!rect) return 'not visible'
    input.x -= rect.left
    input.y -= rect.top
  }
  contacts ??= new Contacts(accepted)
  const next = contacts.apply(accepted, time, input, rect)
  if (!next) return 'stale'
  accepted = next
  if (accepted.end?.reason === 'fall' && !layouts.length) return interrupt()
  if (input.action === 'boost') {
    if (fingers.get(input.pointerId) === ms) boostFinger = input.pointerId
    sound('boost')
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      boost.animate([{ filter: 'brightness(1.5)' }, { filter: 'none' }], 155)
  } else {
    sound(accepted.judgment.word)
    if (accepted.mark) {
      if (fingers.get(input.pointerId) === ms) balanceFinger = input.pointerId
    } else {
      layouts = []
      balanceFinger = undefined
      // Ignore contacts made while the rescued circle was already closed,
      // including those delivered just after its successful resolution.
      if (received >= target) closed = { deadline: target, until: received }
    }
  }
  if (deferred.length && accepted.preview((received - start) / 1000).limit > view.limit) {
    const pending = deferred
    deferred = []
    pending.sort((a, b) =>
      a.ms - b.ms || Number(a.input.action === 'boost') - Number(b.input.action === 'boost'))
    for (const event of pending) {
      if (!accepted || accepted.end) break
      contact(event.ms, event.input)
    }
  }
  advance()
  return 'accepted'
}
function result() {
  const { score, spins } = round.end
  $('.finalTurns span').textContent = labels.spinUnit(spins)
  $('.finalScore span').textContent = labels.pointUnit(score)
  finished(round.end)
  $('#result output').textContent = score
  $('#resultSpins').textContent = round.end.spins
  const level = tier(round.end)
  show('result')
  playCue(level)
}
function frame() {
  if (!paused && screen !== 'result' && !document.hidden) {
    if (round || now() - lastFrame > 0.034) {
      advance()
      const finalFrame =
        !!round?.end &&
        !waiting &&
        (round.end.reason === 'time' || clock - round.end.at - landingDelay >= 1)
      paint(finalFrame)
      if (finalFrame && round && !paused) result()
      lastFrame = now()
    }
  }
  requestAnimationFrame(frame)
}
function pause() {
  if (screen === 'result') return silence()
  if (screen !== 'game' || !$('#error').hidden) return
  advance()
  if (!waiting && !preserved && round?.end?.reason === 'time') paint()
  if (!draw) return
  silence()
  pauseMusic()
  paused = true
  clearFingers()
  gesture = null
  targetDrag = 0
  $('#paused').hidden = false
  $('#resume').hidden = landscape()
  $('#paused p').hidden = !landscape()
  if (!landscape()) $('#resume').focus()
}
$('#resume').onclick = () => {
  if (landscape() || document.hidden || !$('#error').hidden) return
  inputFloor = performance.now()
  start = inputFloor - clock * 1000
  contacts = closed = null
  deferred = []
  controls = []
  paused = false
  $('#paused').hidden = true
  if (accepted && !accepted.end) playMusic()
  paint(true)
  if (!paused) (accepted ? boost : $('#standbyHome')).focus({ preventScroll: true })
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && paused && !$('#resume').hidden && $('#error').hidden) $('#resume').focus()
  if (document.hidden) pause()
})
window.addEventListener('pagehide', pause)
// A launch is measured in horizontal client pixels per arena width. A toolbar
// can change the height repeatedly without changing that frame of reference.
function sameLane(g, rect) {
  return rect.width === g.width && rect.left === g.left && rect.height > 0 &&
    g.scale === viewport?.scale && !landscape() && !document.hidden
}
function resize() {
  if (gesture && !sameLane(gesture, arena.getBoundingClientRect())) {
    gesture = null
    targetDrag = 0
  }
  if (screen === 'result') return fitResult()
  if (landscape() || paused) pause()
  else {
    advance()
    paint()
  }
}
window.addEventListener('resize', () => {
  if (screen === 'game') fitGame()
  resize()
})
viewport?.addEventListener('resize', () => {
  if (screen === 'game' && (fitGame() || gesture)) resize()
})
window.addEventListener('blur', () => {
  if (screen !== 'game' || round) return
  clearFingers()
  gesture = null
  targetDrag = 0
})
document.addEventListener('pointerdown', (e) => {
  const ms = stamp(e)
  if (
    screen !== 'game' ||
    paused ||
    e.button !== 0 ||
    !draw ||
    document.hidden ||
    ms < inputFloor ||
    fingers.has(e.pointerId)
  )
    return
  fingers.set(e.pointerId, ms)
  if (!round) {
    if (fingers.size > 1) {
      gesture = null
      targetDrag = 0
      return
    }
    if (!e.isPrimary || !arena.contains(e.target) || e.target.closest('#standby')) return
    const rect = arena.getBoundingClientRect()
    if (!rect.width || !rect.height || landscape()) return
    try {
      arena.setPointerCapture(e.pointerId)
    } catch {
      // The host may already have taken this pointer. Never start on its late up.
      fingers.delete(e.pointerId)
      return
    }
    $('#guide').hidden = true
    $('#hint').textContent = labels.swipe
    gesture = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      at: ms,
      width: rect.width,
      left: rect.left,
      scale: viewport?.scale,
    }
    return
  }
  if (e.target.closest('#aim')) return
  const layout = controls.findLast((item) => item.at <= ms)
  if (!layout) return
  const action = region(layout, e.clientX, e.clientY)
  if (action === 'margin' || (action === 'boost' ? boostFinger : balanceFinger) !== undefined)
    return
  contact(ms, { action, pointerId: e.pointerId, x: e.clientX, y: e.clientY })
})
document.addEventListener('pointermove', (e) => {
  if (gesture?.id === e.pointerId)
    targetDrag = Math.max(-1, Math.min(1, (e.clientX - gesture.x) / 100))
})
function release(e) {
  if (!fingers.has(e.pointerId) || stamp(e) < fingers.get(e.pointerId)) return
  fingers.delete(e.pointerId)
  if (boostFinger === e.pointerId) {
    boostReleased = performance.now()
    boostFinger = undefined
  }
  if (balanceFinger === e.pointerId) balanceFinger = undefined
  if (gesture?.id !== e.pointerId) return
  const g = gesture
  gesture = null
  targetDrag = 0
  const rect = arena.getBoundingClientRect()
  if (e.type !== 'pointerup' || !sameLane(g, rect)) return
  const launch = swipe({
    width: g.width,
    dx: e.clientX - g.x,
    dy: e.clientY - g.y,
    duration: (stamp(e) - g.at) / 1000,
  })
  if (!launch.direction) {
    $('#hint').textContent = labels.longer
    return
  }
  begin(launch, stamp(e))
}
function begin(launch, ms) {
  accepted = round = new Round(launch)
  inputFloor = start = ms
  round.phase = start / 1000
  round.drag = drag
  started()
  playMusic()
  sound('start')
  paint()
  if (assisted && !paused) boost.focus({ preventScroll: true })
}
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
  document.addEventListener(event, (e) => {
    // Only the standby swipe owns capture. A held balance/boost contact
    // during a round still needs its physical up or cancel.
    if (event === 'lostpointercapture' && round) return
    release(e)
  })
function standbyHome() {
  if (screen === 'game' && !round && !paused) show('home')
}
$('#standbyHome').onclick = standbyHome
$('#keysMode').onclick = () => {
  gesture = null
  targetDrag = 0
  const help = $('#keysHelp')
  help.hidden = !help.hidden
  $('#keysMode').setAttribute('aria-expanded', String(!help.hidden))
  if (!help.hidden) $('#startLeft').focus()
}
function alternative(key, ms) {
  if (screen !== 'game' || paused || document.hidden || !draw || ms < inputFloor) return
  if (!round) {
    if (gesture || fingers.size || !['ArrowLeft', 'ArrowRight'].includes(key)) return
    assisted = true
    begin(swipe({ width: 1, dx: key === 'ArrowLeft' ? -0.5 : 0.5, dy: 0, duration: 0.125 }), ms)
    return
  }
  if (key === 'b') {
    if (boostFinger === undefined) contact(ms, { action: 'boost' })
    return
  }
  const rect = layouts.findLast(layout => layout.at <= ms)?.rect
  if (!rect || !round.mark || balanceFinger !== undefined || !['q', 'e', 'a', 'd'].includes(key)) return
  // The player chooses the quadrant. Model a half-radius offset, never a
  // perfect center hit. Use the same deadlines, scoring and miss penalty.
  const side = key === 'q' || key === 'a' ? 1 : -1
  const { outerRadius } = round.mark
  const { x, y } = center({ side, lower: key === 'a' || key === 'd', outerRadius }, rect)
  contact(ms, { action: 'tap', x: rect.left + x + side * outerRadius / 2, y: rect.top + y })
}
$('#startLeft').onclick = e => alternative('ArrowLeft', stamp(e))
$('#startRight').onclick = e => alternative('ArrowRight', stamp(e))
for (const button of document.querySelectorAll('[data-aim]'))
  button.onclick = e => alternative(button.dataset.aim, stamp(e))
boost.onclick = e => {
  // Native pointer clicks already scored on pointerdown.
  // Some accessibility bridges additionally emit a zero-detail click in
  // the release task. Do not filter physical taps or keydowns by a cooldown.
  if (e.detail === 0 && !e.pointerType && performance.now() - boostReleased > 32)
    alternative('b', stamp(e))
}
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
  if (e.repeat && ['Enter', ' '].includes(e.key)) {
    e.preventDefault()
    return
  }
  if (screen !== 'game' || paused) return
  if (e.key === 'Escape') return standbyHome()
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
  if (!(round ? ['b', 'q', 'e', 'a', 'd'] : ['ArrowLeft', 'ArrowRight']).includes(key)) return
  e.preventDefault()
  if (!e.repeat) alternative(key, stamp(e))
})
$('#play').onclick = $('#again').onclick = () => {
  if (screen !== 'game' && draw && !paused) show('game')
}
$('#back').onclick = () => { if (screen === 'result') show('home') }
function fail(key) {
  stopMusic()
  silence()
  paused = true
  draw = gesture = accepted = round = null
  $('#play').disabled = true
  $('#preparing').hidden = true
  $('#error p').textContent = labels[key]
  document.querySelectorAll('section').forEach((el) => (el.inert = true))
  $('#error').hidden = false
  const unsupported = key === 'unsupported'
  $('#error a').hidden = !unsupported
  $(unsupported ? '#error a' : '#error button').focus()
}
$('#venue').addEventListener('webglcontextlost', () => fail('graphics'))
canvas.addEventListener('webglcontextlost', () => fail('graphics'))
show('home')
try {
  draw = await stage(canvas)
  if (!$('#error').hidden) throw Error('expired')
  paint()
  if (draw && $('#error').hidden) {
    $('#preparing').hidden = true
    $('#play').disabled = false
    requestAnimationFrame(frame)
  }
} catch (error) {
  if ($('#error').hidden)
    fail(['network', 'corrupt', 'unsupported'].includes(error.message) ? error.message : 'graphics')
}
