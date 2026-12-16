import { started, finished, reset, labels } from './menu.js'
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
import { Round, swipe, center, ROUND_SECONDS, BONUS_SECONDS, BONUS_SPINS } from './game.js'
import { stage } from './stage.js'
import { cheers } from './cheer.js'
import { venueIndex, palette } from './venue.js'
import { sparks, rings } from './sparks.js'
import { tier, fitResult } from './result.js'

const $ = (s) => document.querySelector(s)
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
  announced,
  shownAt,
  landingDelay,
  confirmedAt,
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
const fingers = new Set()
let boostFinger, balanceFinger
function clearFingers() {
  fingers.clear()
  boostFinger = balanceFinger = undefined
}
const now = () => performance.now() * 0.001
// DOMHighResTimeStamp, including older Safari's epoch-based events.
const stamp = (e) => (e.timeStamp > 1e12 ? e.timeStamp - performance.timeOrigin : e.timeStamp)
const landscape = () => matchMedia('(orientation:landscape) and (pointer:coarse)').matches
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
  announced = null
  confirmedAt = null
  landingDelay = 0
  waiting = false
  inputFloor = performance.now()
  endTone = timeoutTone = false
  clock = 0
  paused = false
  $('#paused').hidden = true
  if (id === 'home') $('#hero').append(studio)
  if (id === 'game') {
    $('#hint').textContent = labels.swipe
    bonus.textContent = '+' + BONUS_SECONDS + ' ' + labels.seconds
    $('#goal').textContent =
      BONUS_SPINS + ' ' + labels.unit + '  →  +' + BONUS_SECONDS + ' ' + labels.seconds
    arena.prepend(studio)
    prepareMusic()
    if (landscape()) pause()
  }
  paint()
  if (id === 'result') fitResult()
  if (id === 'result') $('#result h2').focus()
}
// Only an unconfirmed timeout waits for in-flight contacts. Scoring always stops at D.
const queueSeconds = 0.45
function paint(finalFrame = false) {
  if (screen === 'result' || paused || !draw) return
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
    bonus.hidden = !round || round.time - round.bonusAt > 1.1 || !!view.end
    boost.hidden = !view || !!view.end
    $('#hint').hidden = !!round
    $('#goal').hidden = !!round || !!gesture
    $('#guide').hidden = !!round || !!gesture
    boost.classList.toggle('aiming', !!view?.mark)
    // Retain the layout for contacts already in the input queue. A fresh
    // touch cannot hit this mark once its deadline has passed.
    marker.classList.toggle('expired', waiting)
    const missed = view?.end?.reason === 'fall' && clock - confirmedAt < 0.2
    marker.classList.toggle('missed', missed)
    marker.classList.toggle('retry', !waiting && !view?.end && !!view?.mark?.misses)
    const m = view?.mark,
      j = view?.judgment
    if (j !== announced) {
      announced = j
      shownAt = clock
      if (j && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        judge.getAnimations().forEach((a) => a.cancel())
        judge.animate([{ scale: '.8' }, { scale: '1.1', offset: 0.34 }, { scale: '1' }], 180)
      }
    }
    const word =
      view?.end?.reason === 'time'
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
    marker.hidden = !m || (!!view.end && !missed) || (waiting && !layouts.length)
    if (!marker.hidden && !missed) {
      rect = arena.getBoundingClientRect()
      const { x, y } = center(m, rect)
      marker.style.cssText = `--tint:${palette[venueIndex(view.spins)]};left:${x}px;top:${y}px;width:${2 * m.outerRadius}px;height:${2 * m.outerRadius}px;--arc:${Math.max(0, m.deadline - clock) / m.window}turn`
      marker.firstElementChild.style.width = marker.firstElementChild.style.height =
        2 * m.innerRadius + 'px'
    }
  }
  if (!round) drag += (targetDrag - drag) * 0.55
  try {
    const fast = draw(
      view,
      view ? (waiting ? view.time : clock - landingDelay) : now(),
      drag,
      screen === 'home',
      finalFrame,
    )
    if (screen === 'game') {
      effects(view, fast)
      cheer(view)
      pop(!view?.end && view?.judgment?.target, clock - shownAt)
    }
    if (rect) {
      const last = layouts.at(-1)?.rect
      const at = performance.now()
      if (!last) {
        if (at >= start + view.mark.deadline * 1000) return interrupt()
        if (!accepted.mark) accepted.published = { ...view.mark }
        sound('tilt')
      }
      if (!last || ['width', 'height', 'left', 'top'].some((k) => last[k] !== rect[k]))
        layouts.push({ at, rect })
    }
  } catch {
    fail('graphics')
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
    if (clock < round.end.at + queueSeconds) {
      waiting = true
      return
    }
    accepted = round
    landingDelay = queueSeconds
  }
  if (confirmedAt == null) {
    confirmedAt = clock
    prepareCue(tier(round.end))
    if (round.end.reason === 'time') landingDelay = clock - round.end.at
  }
  stopMusic()
  if (round.end.reason === 'fall' && !round.mark.misses && !timeoutTone) {
    sound('bad')
    timeoutTone = true
  }
  if (!endTone && clock - round.end.at - landingDelay >= 0.34) {
    sound('end')
    endTone = true
  }
}
function contact(ms, input) {
  if (ms < inputFloor || accepted.end) return
  const limit = round.end?.at ?? round.mark?.deadline
  const time = (ms - start) / 1000
  if (limit !== undefined) {
    const deadline = start + limit * 1000
    if (performance.now() >= deadline + queueSeconds * 1000) return advance()
    // A newer event at or beyond D closes the input timeline immediately.
    if (ms >= deadline) {
      // Start the landing from its first pose, even if most of the timeout
      // hold has elapsed. Otherwise the end cue cuts off the bad cue.
      landingDelay = Math.max(0, (performance.now() - deadline) / 1000)
      accepted.advance(limit)
      return advance()
    }
  }
  let rect
  if (input.action === 'tap') {
    rect = layouts.findLast((layout) => layout.at <= ms)?.rect
    if (!rect) return
    balanceFinger = input.pointerId
    input.x -= rect.left
    input.y -= rect.top
  }
  inputFloor = ms
  const previous = accepted.judgment
  accepted.advance(time, input, rect)
  if (accepted.end?.reason === 'fall' && !layouts.length) return interrupt()
  if (input.action === 'boost' && !accepted.end) {
    sound('boost')
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      boost.animate([{ filter: 'brightness(1.5)' }, { filter: 'none' }], 155)
  }
  if (accepted.judgment !== previous) sound(accepted.judgment.word)
  if (input.action === 'tap' && !accepted.mark) {
    layouts = []
    // Holding a successful tap must not block a fresh tap on the next circle.
    balanceFinger = undefined
  }
  advance()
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
        (round.end.reason === 'time'
          ? clock - confirmedAt >= 5
          : clock - round.end.at - landingDelay >= 1)
      paint(finalFrame)
      // Commit only once, after the last successful landing frame.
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
  paused = false
  $('#paused').hidden = true
  if (accepted && !accepted.end) playMusic()
  paint()
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && paused && !$('#resume').hidden && $('#error').hidden) $('#resume').focus()
  if (document.hidden) pause()
})
window.addEventListener('pagehide', pause)
window.addEventListener('resize', () => {
  gesture = null
  targetDrag = 0
  if (screen === 'result') return fitResult()
  if (landscape() || paused) pause()
  else paint()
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
  fingers.add(e.pointerId)
  if (!round) {
    if (fingers.size !== 1 || !e.isPrimary || !arena.contains(e.target)) return
    const rect = arena.getBoundingClientRect()
    $('#guide').hidden = true
    $('#hint').textContent = labels.swipe
    arena.setPointerCapture(e.pointerId)
    gesture = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      at: ms,
      width: rect.width,
      height: rect.height,
    }
    return
  }
  // Each control accepts its own first contact, even if it isn't the primary touch.
  if (boost.contains(e.target) && boostFinger === undefined) {
    boostFinger = e.pointerId
    contact(ms, { action: 'boost' })
  } else if (arena.contains(e.target) && balanceFinger === undefined) {
    contact(ms, { action: 'tap', pointerId: e.pointerId, x: e.clientX, y: e.clientY })
  }
})
document.addEventListener('pointermove', (e) => {
  if (gesture?.id === e.pointerId)
    targetDrag = Math.max(-1, Math.min(1, (e.clientX - gesture.x) / 100))
})
function release(e) {
  fingers.delete(e.pointerId)
  if (boostFinger === e.pointerId) boostFinger = undefined
  if (balanceFinger === e.pointerId) balanceFinger = undefined
  if (gesture?.id !== e.pointerId) return
  const g = gesture
  gesture = null
  targetDrag = 0
  const rect = arena.getBoundingClientRect()
  if (e.type !== 'pointerup' || rect.width !== g.width || rect.height !== g.height) return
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
  accepted = round = new Round(launch)
  inputFloor = start = stamp(e)
  round.phase = start / 1000
  round.drag = drag
  started()
  playMusic()
  sound('start')
  paint()
}
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
  document.addEventListener(event, (e) => {
    if (event === 'lostpointercapture') {
      if (gesture?.id === e.pointerId) {
        gesture = null
        targetDrag = 0
      }
      return
    }
    release(e)
  })
$('#play').onclick = $('#again').onclick = () => show('game')
$('#back').onclick = () => show('home')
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
  $('#error button').focus()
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
