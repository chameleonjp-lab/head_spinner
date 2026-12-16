const { chromium, webkit } = require('playwright')
const fs = require('node:fs')
const engine = process.argv[2] || 'chromium'
async function run() {
  const browser = await { chromium, webkit }[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const page = await browser.newPage({
      hasTouch: true,
      isMobile: true,
      locale: 'ja',
      viewport: { width: 402, height: 874 },
    })
    page.on('pageerror', (e) => {
      console.error(e)
      process.exitCode = 1
    })
    await page.route('**/*', async (r) => {
      const url = new URL(r.request().url())
      if (url.origin !== 'http://127.0.0.1:3000') return r.abort()
      const js = (body) => r.fulfill({ contentType: 'text/javascript', body })
      if (url.pathname === '/src/stage.js')
        return js('export async function stage(){return ()=>true}')
      if (url.pathname === '/src/audio.js')
        return js(`
        export const silence=()=>{},prepareMusic=()=>{},playMusic=()=>{},pauseMusic=()=>{},stopMusic=()=>{},prepareCue=()=>{},playCue=()=>{}
        export const sound=name=>window.tones.push(name)`)
      if (url.pathname === '/src/app.js')
        return js(
          fs
            .readFileSync('src/app.js', 'utf8')
            .replaceAll('requestAnimationFrame(frame)', 'window.step=frame')
            .replace('finished(round.end)', 'window.records++;finished(round.end)') +
            '\nwindow.inspect=()=>({accepted,round,waiting,show,boostFinger,balanceFinger,paused})',
        )
      return r.continue()
    })
    await page.addInitScript(() => {
      window.ms = 10000
      window.records = 0
      window.tones = []
      Object.defineProperty(performance, 'now', { value: () => ms })
      Element.prototype.setPointerCapture = () => {}
    })
    await page.goto('http://127.0.0.1:3000/')
    await page.waitForSelector('#play:enabled')
    const errors = []
    for (const [width, height] of [
      [402, 874],
      [320, 568],
      [390, 844],
      [430, 932],
    ]) {
      await page.setViewportSize({ width, height })
      const report = await page.evaluate(suite)
      console.log(engine, width, JSON.stringify(report))
      errors.push(...report.errors)
    }
    if (errors.length) throw Error(errors.join('\n'))
  } finally {
    await browser.close()
  }
}
async function suite() {
  const errors = [],
    checks = {}
  function check(key, ok, detail = '') {
    checks[key] = (checks[key] || 0) + 1
    if (!ok && !errors.some((s) => s.startsWith(key + ' ')))
      errors.push(key + ' ' + JSON.stringify(detail))
  }
  const el = (id) => document.getElementById(id)
  const box = (id) => el(id).getBoundingClientRect()
  const mid = (id) => {
    const b = box(id)
    return [b.left + b.width / 2, b.top + b.height / 2]
  }
  let start, B, M, D, m
  function fire(id, pos, t, type = 'down', received = t) {
    window.ms = start + received
    const [x, y] = pos
    const target = document.elementFromPoint(x, y)
    const e = new PointerEvent(type === 'lostpointercapture' ? type : 'pointer' + type, {
      bubbles: true,
      pointerType: 'touch',
      pointerId: id,
      clientX: x,
      clientY: y,
      isPrimary: id === 1,
      button: 0,
    })
    Object.defineProperty(e, 'timeStamp', { value: start + t })
    target.dispatchEvent(e)
  }
  function tick(t) {
    window.ms = start + t
    step()
  }
  function setup(speed = 'slow', side = 'right', height = 'lower', show = 1205) {
    window.ms += 1000
    window.tones = []
    inspect().show('game')
    start = ms + 200
    const x = innerWidth / 8
    fire(1, [x, 310], speed === 'slow' ? -125 : -50)
    fire(1, [x + innerWidth * (speed === 'slow' ? 0.5 : 0.75), 310], 0, 'up')
    inspect().accepted.choose = () => [side, height]
    B = mid('boost')
    if (speed === 'rapid')
      for (let i = 1; i <= 10; i++) {
        fire(1, B, 100 * i)
        fire(1, B, 100 * i + 30, 'up')
      }
    tick(show)
    M = mid('mark')
    m = inspect().round.mark
    D = m.deadline * 1000
  }
  const boosts = () => tones.filter((t) => t === 'boost').length
  const state = () => inspect().accepted
  for (const reverse of [false, true]) {
    setup()
    const edge = [B[0], box('boost').top - (innerWidth === 320 ? 10 : 17)]
    if (reverse) fire(2, M, 1360)
    fire(1, edge, 1360)
    if (!reverse) fire(2, M, 1360)
    check('01', state().counts.great === 1 && !state().counts.bad && !boosts(), [edge, tones])
  }
  for (const delta of [0, 1, 20]) {
    for (const second of [3500, 3680, 3750]) {
      const rows = []
      for (const reverse of [false, true]) {
        setup()
        const t = delta ? 1350 : 1360
        if (reverse) fire(3, M, t, 'down', 1390)
        fire(reverse ? 2 : 1, B, t + delta, 'down', 1391)
        if (!reverse) fire(2, M, t, 'down', 1392)
        const a = state()
        tick(2850)
        rows.push([
          a.judgment?.points,
          a.score,
          a.speed,
          a.next,
          inspect().round.mark?.deadline,
          boosts(),
          a.counts.great,
        ])
        if (!delta) {
          fire(4, mid('mark'), second)
          check('02-second', state().counts.great === (second < 3750 ? 2 : 1), [
            second,
            reverse,
            rows,
          ])
        }
      }
      check(
        delta ? '03' : '02',
        JSON.stringify(rows[0]) === JSON.stringify(rows[1]) &&
          rows[0][6] === 1 &&
          rows[0][5] === 1 &&
          (delta || innerWidth !== 402 || rows[0][0] === 282),
        rows,
      )
    }
  }
  for (const first of [false, true]) {
    setup()
    if (first) fire(1, B, D + 2, 'down', D + 12)
    fire(2, M, D - 1, 'down', D + 12.5)
    if (!first) fire(1, B, D + 2, 'down', D + 13)
    check('04', state().counts.great === 1 && !boosts(), [first, tones])
    fire(1, B, D + 14, 'up')
    fire(1, B, D + 20)
    check('04-next', boosts() === 1, tones)
  }
  for (const offset of [449, 450, 451]) {
    setup()
    fire(2, M, D - 1, 'down', D + offset)
    check('04-limit', state().counts.great === +(offset < 450), [offset, tones])
  }
  setup('rapid', 'right', 'lower', 1630)
  fire(2, M, 1780)
  check('05', state().counts.great === 1, [D, tones])
  for (const p of [15, 40, 49, 50, 51, 75]) {
    setup('rapid')
    const t = 1200 + p * m.window * 10
    fire(2, [innerWidth - M[0], M[1]], t)
    tick(t)
    check('06', !!state().end === p >= 50 && state().counts.bad === 1, [p, state().mark])
    check('08', !el('mark').classList.contains('retry'), p)
    fire(2, M, t + 1, 'cancel')
    fire(3, M, t + 65)
    tick(t + 600)
    check('06-retry', state().counts.great === +(p === 15) && state().counts.bad === 1, [p, tones])
  }
  for (const [dx, word] of [
    [24, 'great'],
    [24.1, 'NICE'],
    [40, 'NICE'],
    [40.1, 'bad'],
    [47, 'bad'],
  ]) {
    setup('fast')
    const a = box('arena')
    fire(2, [a.left + a.width * 0.24 + dx, a.top + a.height * 0.69], 1300)
    check('07', state().judgment?.word === word, [dx, tones])
  }
  for (const change of [0, 60, 120, 174]) {
    setup()
    el('game').style.height = el('game').style.minHeight = innerHeight - change + 'px'
    tick(1320)
    fire(2, M, 1310, 'down', 1330)
    check('09', state().counts.great === 1 && !boosts(), [change, M, tones])
    el('game').style.height = el('game').style.minHeight = ''
  }
  setup()
  tick(D + 1)
  check(
    '10',
    inspect().waiting &&
      el('boost').getAttribute('aria-disabled') === 'true' &&
      el('contactStatus')?.textContent === '判定中…',
    tones,
  )
  return { checks, errors }
}
run()
