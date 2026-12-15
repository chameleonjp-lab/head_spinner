import { started, finished, reset, labels } from './menu.js'
import { silence, sound } from './audio.js'
import { Round, swipe, center } from './game.js'
import { stage } from './stage.js'

const $ = (s) => document.querySelector(s)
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
  visibleAt,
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
  visibleAt = Infinity
  inputFloor = performance.now()
  endTone = timeoutTone = false
  clock = 0
  paused = false
  $('#paused').hidden = true
  if (id === 'home') $('#hero').append(studio)
  if (id === 'game') {
    arena.prepend(studio)
    if (landscape()) pause()
  }
  paint()
}
function paint(finalFrame = false) {
  if (screen === 'result' || paused || !draw) return
  if (screen === 'game') {
    const score = String(round?.score ?? 0)
    const counter = $('#hud output')
    if (counter.textContent !== score) counter.textContent = score
    boost.hidden = !round || !!round.end
    $('#hint').hidden = !!round
    const m = round?.mark,
      j = round?.judgment
    const word = j && (round.end || clock - j.at < 0.4) ? j.word : ''
    const message = word || (!j && m ? labels.tap : '')
    if (judge.textContent !== message) {
      judge.dataset.grade = word
      judge.textContent = message
    }
    marker.hidden = !m || !!round.end
    if (!marker.hidden) {
      const { x, y } = center(m, arena.getBoundingClientRect())
      marker.style.cssText = `left:${x}px;top:${y}px;width:${2 * m.outerRadius}px;height:${2 * m.outerRadius}px;--arc:${(m.deadline - clock) / m.window}turn`
      marker.firstElementChild.style.width = marker.firstElementChild.style.height =
        2 * m.innerRadius + 'px'
    }
  }
  if (!round) drag += (targetDrag - drag) * 0.55
  try {
    draw(round, round ? clock : now(), drag, screen === 'home', finalFrame)
    if (round?.mark && !round.end && visibleAt === Infinity) {
      visibleAt = performance.now()
      sound('tilt')
    }
  } catch {
    fail('graphics')
  }
}
function advance() {
  if (!accepted || paused) return
  clock = Math.max(accepted.time, (performance.now() - start) / 1000)
  round = accepted.preview(clock)
  if (!round.end) return
  const fall = clock - round.end.at
  // Let queued contact tasks run before the timeout cue. A missed tap
  // already played its own sound, even if its label has since faded.
  if (!round.mark.misses && !timeoutTone && fall >= 0.1) {
    sound('bad')
    timeoutTone = true
  }
  if (!endTone && fall >= 0.34) {
    sound('end')
    endTone = true
  }
}
function contact(ms, input, rect) {
  if (ms < inputFloor || accepted.end) return
  // Compare on the original ms timeline to avoid rounding an exact
  // deadline down when subtracting a large time origin.
  const limit = round.mark?.deadline
  const time = (ms - start) / 1000
  if (limit !== undefined && ms >= start + limit * 1000) return
  if (input.action === 'tap' && ms < visibleAt) return
  inputFloor = ms
  const previous = accepted.judgment
  accepted.advance(time, input, rect)
  if (input.action === 'boost' && !accepted.end) sound('boost')
  if (accepted.judgment !== previous && !(timeoutTone && accepted.judgment.word === 'bad'))
    sound(accepted.judgment.word)
  if (input.action === 'tap' && !accepted.mark) visibleAt = Infinity
  if (!accepted.end && input.action === 'tap') endTone = timeoutTone = false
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
      const finalFrame = !!round?.end && clock - round.end.at > 1.07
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
  const rect = arena.getBoundingClientRect()
  if (arena.contains(e.target)) {
    if (!round) {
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
      contact(ms, { action: 'tap', x: e.clientX - rect.left, y: e.clientY - rect.top }, rect)
    }
  } else if (e.target === boost && round) contact(ms, { action: 'boost' }, rect)
})
document.addEventListener('pointermove', (e) => {
  if (gesture?.id === e.pointerId) targetDrag = Math.max(-1, Math.min(1, (e.clientX - gesture.x) / 100))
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
  if (!launch.direction) return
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
  $('#error').hidden = false
}
canvas.addEventListener('webglcontextlost', () => fail('graphics'))
show('home')
try {
  draw = await stage(canvas)
  paint()
  if (draw && $('#error').hidden) {
    $('#preparing').hidden = true
    $('#play').disabled = false
    requestAnimationFrame(frame)
  }
} catch (error) {
  fail(['network', 'corrupt'].includes(error.message) ? error.message : 'graphics')
}
