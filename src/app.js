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
  paused,
  gesture,
  drag = 0,
  start = 0,
  clock = 0,
  lastFrame = 0
const fingers = new Set()
const now = () => performance.now() * 0.001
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
  round = null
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
function paint() {
  if (screen === 'result' || paused || !draw) return
  if (screen === 'game') {
    const score = String(round?.score ?? 0)
    const counter = $('#hud output')
    if (counter.textContent !== score) counter.textContent = score
    boost.hidden = !round || !!round.end
    $('#hint').hidden = !!round
    const m = round?.mark,
      j = round?.judgment
    const word = j && clock - j.at < 0.4 ? j.word : ''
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
  draw(round, round ? clock : now(), drag, screen === 'home')
}
function advance(input) {
  if (!round || paused) return
  clock = Math.max(clock, now() - start)
  const before = round.judgment,
    old = round.mark,
    end = round.end
  round.advance(clock, input, arena.getBoundingClientRect())
  if (input?.action === 'boost' && !round.end) sound('boost')
  if (old !== round.mark && round.mark) sound('tilt')
  if (before !== round.judgment) sound(round.judgment.word)
  if (end && clock - end.at >= 0.24 && !round.endTone) {
    sound('end')
    round.endTone = true
  }
  if (!end && round.end) {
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
  }
}
function frame() {
  if (!paused && screen !== 'result' && !document.hidden) {
    if (round || now() - lastFrame > 0.034) {
      advance()
      if (round?.end && clock - round.end.at > 1.07) show('result')
      else paint()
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
  start = now() - clock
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
  fingers.add(e.pointerId)
  if (screen !== 'game' || paused || fingers.size !== 1 || !e.isPrimary || e.button !== 0 || round?.end)
    return
  const rect = arena.getBoundingClientRect()
  if (arena.contains(e.target)) {
    if (!round) {
      arena.setPointerCapture(e.pointerId)
      gesture = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        at: e.timeStamp,
        width: rect.width,
        height: rect.height,
      }
    } else if (!marker.hidden) {
      advance({ action: 'tap', x: e.clientX - rect.left, y: e.clientY - rect.top })
    }
  } else if (e.target === boost && round) advance({ action: 'boost' })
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
    duration: (e.timeStamp - g.at) / 1000,
  })
  if (!launch.direction) return
  round = new Round(launch)
  start = now()
  round.phase = start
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
const fail = () => {
  silence()
  paused = true
  gesture = null
  $('#error').hidden = false
}
canvas.addEventListener('webglcontextlost', fail)
show('home')
try {
  draw = await stage(canvas)
  paint()
  $('#play').disabled = false
  requestAnimationFrame(frame)
} catch (error) {
  console.error(error)
  fail()
}
