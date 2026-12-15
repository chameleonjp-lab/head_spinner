import { started, finished, reset, labels } from './menu.js'
import { silence, sound } from './audio.js'
import { Round, swipe, center } from './game.js'
import { stage } from './stage.js'

const $ = (s) => document.querySelector(s)
if (!$('#error').hidden) throw Error('Startup expired')
const arena = $('#arena'),
  marker = $('#mark'),
  judge = $('#judge'),
  boost = $('#boost')
const studio = $('#studio'),
  canvas = $('canvas')
let targetDrag = 0,
  draw,
  screen,
  round,
  accepted,
  layouts = [],
  announced,
  shownAt,
  landingDelay,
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
const now = () => performance.now() * 0.001
// DOMHighResTimeStamp, including older Safari's epoch-based events.
const stamp = (e) => (e.timeStamp > 1e12 ? e.timeStamp - performance.timeOrigin : e.timeStamp)
const landscape = () => matchMedia('(orientation:landscape) and (pointer:coarse)').matches
function show(id) {
  screen = id
  if (id !== 'result') {
    reset()
    silence()
  }
  for (const s of document.querySelectorAll('section')) s.hidden = s.id !== id
  window.scrollTo(0, 0)
  gesture = null
  targetDrag = drag = 0
  accepted = round = null
  layouts = []
  announced = null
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
    arena.prepend(studio)
    if (landscape()) pause()
  }
  paint()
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
    boost.hidden = !view || !!view.end
    $('#hint').hidden = !!round
    $('#guide').hidden = !!round || !!gesture
    boost.classList.toggle('aiming', !!view?.mark)
    marker.classList.toggle('retry', !!view?.mark?.misses)
    const m = view?.mark,
      j = view?.judgment
    if (j !== announced) {
      announced = j
      shownAt = clock
    }
    const word = j && (j.word === 'bad' || clock - shownAt < 0.4) ? j.word : ''
    const message = word || (!j && m && !waiting ? labels.target : '')
    if (judge.textContent !== message) {
      judge.dataset.grade = word
      judge.textContent = message
    }
    marker.hidden = !m || !!view.end
    if (!marker.hidden) {
      rect = arena.getBoundingClientRect()
      const { x, y } = center(m, rect)
      marker.style.cssText = `left:${x}px;top:${y}px;width:${2 * m.outerRadius}px;height:${2 * m.outerRadius}px;--arc:${Math.max(0, m.deadline - clock) / m.window}turn`
      marker.firstElementChild.style.width = marker.firstElementChild.style.height =
        2 * m.innerRadius + 'px'
    }
  }
  if (!round) drag += (targetDrag - drag) * 0.55
  try {
    draw(
      view,
      view ? (waiting ? view.time : clock - landingDelay) : now(),
      drag,
      screen === 'home',
      finalFrame,
    )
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
  if (!layouts.length) return interrupt()
  if (!accepted.end) {
    if (clock < round.end.at + queueSeconds) {
      waiting = true
      return
    }
    accepted = round
    landingDelay = queueSeconds
  }
  if (!round.mark.misses && !timeoutTone) {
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
  const limit = round.mark?.deadline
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
    input.x -= rect.left
    input.y -= rect.top
  }
  inputFloor = ms
  const previous = accepted.judgment
  accepted.advance(time, input, rect)
  if (accepted.end && !layouts.length) return interrupt()
  if (input.action === 'boost' && !accepted.end) {
    sound('boost')
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      boost.animate([{ filter: 'brightness(1.5)' }, { filter: 'none' }], 155)
  }
  if (accepted.judgment !== previous) sound(accepted.judgment.word)
  if (input.action === 'tap' && !accepted.mark) layouts = []
  advance()
}
function result() {
  const score = round.end.score
  finished(round.end)
  $('#result output').textContent = score
  $('#counts').replaceChildren(
    ...Object.entries(round.counts).map(([word, count]) => {
      const div = document.createElement('div')
      div.innerHTML = '<b data-grade="' + word + '">' + word + '</b>' + count
      return div
    }),
  )
  show('result')
}
function frame() {
  if (!paused && screen !== 'result' && !document.hidden) {
    if (round || now() - lastFrame > 0.034) {
      advance()
      const finalFrame = !!round?.end && clock - round.end.at - landingDelay >= 1
      paint(finalFrame)
      // Commit only once, after the last successful landing frame.
      if (finalFrame && round && !paused) result()
      lastFrame = now()
    }
  }
  requestAnimationFrame(frame)
}
function pause() {
  if (screen !== 'game' || !$('#error').hidden) return
  advance()
  silence()
  paused = true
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
  paint()
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && paused && !$('#resume').hidden && $('#error').hidden) $('#resume').focus()
  if (document.hidden) {
    fingers.clear()
    pause()
  }
})
window.addEventListener('pagehide', () => {
  fingers.clear()
  pause()
})
window.addEventListener('resize', () => {
  gesture = null
  targetDrag = 0
  if (landscape() || paused) pause()
  else paint()
})
document.addEventListener('pointerdown', (e) => {
  const ms = stamp(e)
  if (fingers.has(e.pointerId) || ms < inputFloor) return
  fingers.add(e.pointerId)
  if (
    screen !== 'game' ||
    paused ||
    fingers.size !== 1 ||
    !e.isPrimary ||
    e.button !== 0 ||
    !draw ||
    document.hidden
  )
    return
  if (arena.contains(e.target)) {
    if (!round) {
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
    } else {
      contact(ms, { action: 'tap', x: e.clientX, y: e.clientY })
    }
  } else if (e.target === boost && round) contact(ms, { action: 'boost' })
})
document.addEventListener('pointermove', (e) => {
  if (gesture?.id === e.pointerId)
    targetDrag = Math.max(-1, Math.min(1, (e.clientX - gesture.x) / 100))
})
function release(e) {
  fingers.delete(e.pointerId)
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
