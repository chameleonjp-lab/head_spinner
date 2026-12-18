const assert = require('node:assert/strict')
const fs = require('node:fs')
const engine = process.argv[2] || 'chromium'
const origin = 'http://127.0.0.1:3000'

async function run() {
  const browser = await require('playwright')[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const page = await browser.newPage({
      hasTouch: true, isMobile: true, locale: 'ja', viewport: { width: 402, height: 874 },
    })
    page.on('pageerror', (e) => { throw e })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      const js = body => route.fulfill({ contentType: 'text/javascript', body })
      if (url.pathname === '/src/stage.js')
        return js('export async function stage(){return ()=>{if(window.broken) throw Error("draw")}}')
      if (url.pathname === '/src/audio.js')
        return js(`
          export const silence=()=>{},prepareMusic=()=>{},playMusic=()=>{},pauseMusic=()=>{},
            stopMusic=()=>{},prepareCue=()=>{},playCue=()=>{},sound=name=>window.tones.push(name)`)
      if (url.pathname === '/src/app.js')
        return js(fs.readFileSync('src/app.js', 'utf8')
          .replaceAll('requestAnimationFrame(frame)', 'window.step=frame')
          .replace('finished(round.end)', 'window.completed=round; window.results++; finished(round.end)') +
          '\nwindow.read=()=>({round,accepted,waiting,clock,paused})')
      return route.continue()
    })
    await page.addInitScript(() => {
      window.ms = 10000
      window.tones = []
      window.results = window.writes = 0
      Math.random = () => 0.75
      Object.defineProperty(performance, 'now', { value: () => ms })
      Element.prototype.setPointerCapture = () => {}
      const save = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key === 'head-spinner.bestPoints') writes++
        save.call(this, key, value)
      }
    })
    const cases = {}
    for (const key of ['A', 'B', 'frame', 'edge', 'held', 'leave', 'C', 'D', '449', '450', '451', 'noBoost', 'early', 'broken', 'late', 'full']) {
      await page.goto(origin)
      await page.waitForSelector('#play:enabled')
      await page.evaluate(() => localStorage.clear())
      const row = cases[key] = await page.evaluate(play, key)
      if (key === 'A') console.log(engine, 'contact trace ms', JSON.stringify(row.trace))
      else console.log(engine, key, 'last inputs', JSON.stringify(row.trace.slice(72)))
      delete row.trace
      // Wait on the same two queues as the app, without advancing the game clock.
      await page.evaluate(async () => {
        if (navigator.locks) for (const key of ['bestTurns', 'bestPoints'])
          await navigator.locks.request('head-spinner.' + key, () => {})
      })
      row.saved = await page.evaluate(() => [localStorage['head-spinner.bestTurns'], localStorage['head-spinner.bestPoints'], writes])
      if (key === 'early') {
        await page.reload()
        await page.waitForSelector('#play:enabled')
        row.restored = await page.locator('#home .bestTurns, #home .best strong').allTextContents()
      }
      console.log(engine, key, JSON.stringify(row))
    }
    const { A, B, C, D } = cases
    assert.equal(A.score, 24960, 'every visual center must receive all 150 accuracy points')
    assert.equal(C.score, 24495)
    assert.deepEqual(B, A)
    assert.deepEqual(cases.frame, A)
    assert.deepEqual(cases.edge.outcome, A.outcome)
    assert.equal(A.outcome.reason, 'fall')
    assert(A.outcome.mark && A.outcome.results === 1 && A.outcome.endTones === 1)
    assert.equal(cases.noBoost.great, 17)
    assert.equal(cases.noBoost.boosts, 55)
    assert.deepEqual(D, C)
    assert.equal(cases.held.great, 17)
    assert.equal(cases.held.judgment.word, 'bad')
    assert.deepEqual(cases.leave.saved, ['99', String(C.score), 1])
    assert.deepEqual([A.spins, A.timer, A.limit, A.great, A.boosts], [100, '5.0', 25, 18, 56])
    assert.deepEqual([C.spins, C.reason, C.limit, C.great, C.boosts], [99, 'time', 20, 17, 55])
    assert.equal(cases[449].limit, 25)
    for (const key of ['450', '451', 'noBoost']) assert.equal(cases[key].reason, 'time')
    for (const key of ['full', 'early', 'late']) assert.deepEqual(cases[key].saved, ['99', String(C.score), 1])
    assert.deepEqual(cases.early.restored, ['99', String(C.score)])
    assert.equal(cases.full.results, 1)
    assert.equal(cases.full.endTones, 1)
    assert.equal(cases.broken.error, true)
    assert.equal(cases.broken.results, 0)
    assert.equal(cases.late.error, false)
    assert.equal(cases.late.results, 1)
    assert.equal(cases.broken.saved[2], 0)
  } finally {
    await browser.close()
  }
}

function play(key) {
  const el = id => document.getElementById(id)
  const mid = id => {
    const b = el(id).getBoundingClientRect()
    if (!b.width) throw Error('missing ' + id + ' at ' + ms)
    return [b.left + b.width / 2, b.top + b.height / 2]
  }
  const trace = []
  let lastDraw = 0
  el('play').click()
  const start = ms + 200
  function tick(t) {
    window.ms = start + t
    lastDraw = t
    step()
  }
  function fire(type, pointerId, [x, y], time, received = time) {
    window.ms = start + received
    const e = new PointerEvent('pointer' + type, {
      clientX: x, clientY: y, bubbles: true, pointerType: 'touch',
      isPrimary: pointerId === 1, pointerId, button: 0,
    })
    Object.defineProperty(e, 'timeStamp', { value: start + time })
    document.elementFromPoint(x, y).dispatchEvent(e)
  }
  function tap(id, time, received = time) {
    const pos = mid(id)
    trace.push({ id, lastDraw, time, received, pos })
    const finger = id === 'boost' ? 1 : 2
    fire('down', finger, pos, time, received)
    fire('up', finger, pos, time + 1, received + 1)
  }
  fire('down', 1, [42, 340], -125)
  fire('up', 1, [243, 340], 0)
  if (Math.abs(read().round.speed - 2.4) > 1e-10) throw Error('wrong launch')
  const marks = [1390, 2587, 3716, 4817, 5906, 6990, 8072, 9152, 10232,
    11312, 12391, 13470, 14549, 15628, 16707, 17786, 18864]
  const boosts = Array.from({ length: 55 }, (_, i) => 220 + i * 360)
  for (const t of [...marks, ...boosts].sort((a, b) => a - b)) {
    tick(t - 1)
    tap(marks.includes(t) ? 'mark' : 'boost', t)
  }
  tick(19820)
  if (read().round.spins !== 99) throw Error('wrong lead-in')
  if (key === 'held') {
    fire('down', 2, [innerWidth / 2, 340], 20002, 20003)
    fire('down', 3, mid('mark'), 20003, 20004)
    tap('boost', 19830, 20006)
    tick(20015)
  } else if (key === 'leave') {
    window.ms = start + 20500
    dispatchEvent(new Event('pagehide'))
  } else if (['A', 'B', 'frame', 'edge'].includes(key)) {
    if (key === 'A') tap('boost', 19830, 20003)
    tap('mark', 20002, key === 'A' ? 20006 : 20003)
    if (key === 'frame') tick(20004)
    if (key !== 'A') tap('boost', 19830, key === 'edge' ? 20449 : 20006)
    tick(key === 'edge' ? 20450 : 20015)
  } else {
    if (key === 'D') tick(20001)
    if (key === 'C' || key === 'D') tap('boost', 19830, 20500)
    if (Number(key)) tap('boost', 19830, 20000 + Number(key))
    if (key === 'noBoost') tap('mark', 20002, 20003)
    if (key === 'broken') window.broken = true
    tick(20500 + (['C', 'D'].includes(key) ? 2 : 0))
  }
  const r = read().round ?? window.completed
  const row = { trace, timer: el('timer').textContent, spins: r?.spins, score: r?.score,
    reason: r?.end?.reason, next: r?.next, limit: r?.limit, judgment: r?.judgment,
    great: tones.filter(t => t === 'great').length, boosts: tones.filter(t => t === 'boost').length }
  if (['A', 'B', 'frame', 'edge'].includes(key)) {
    tick(20860)
    const mark = read().round.mark
    tick(22500)
    const end = read().round.end
    tick(23700)
    tick(23900)
    row.outcome = { mark, ...end, results, endTones: tones.filter(t => t === 'end').length }
  }
  if (['full', 'early', 'late'].includes(key)) {
    if (results !== 1 || el('result').hidden || !el('game').hidden) throw Error('late result')
    if (key === 'late') window.broken = true
    if (key !== 'early') { tick(25520); tick(26000) }
  }
  return { ...row, results, endTones: tones.filter(t => t === 'end').length, error: !el('error').hidden }
}
run()
