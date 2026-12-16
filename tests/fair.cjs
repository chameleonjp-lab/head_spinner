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
          if (second === 3750) tick(4200)
          const failed = second === 3750
          check(
            '02-second',
            state().counts.great === (failed ? 1 : 2) &&
              state().counts.bad === +failed &&
              (state().end?.reason === 'fall') === failed &&
              tones.filter((t) => t === 'great').length === (failed ? 1 : 2) &&
              tones.filter((t) => t === 'bad').length === +failed,
            [second, reverse, rows],
          )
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
    check('04-limit', state().counts.great === +(offset < 450) && !!state().end === offset >= 450, [
      offset,
      tones,
    ])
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
  for (const speed of ['slow', 'fast', 'rapid'])
    for (const side of ['left', 'right'])
      for (const height of ['lower', 'upper'])
        for (const word of ['great', 'NICE', 'bad'])
          for (const delta of [-80, -1, 0, 'reverse', 1, 80]) {
            setup(speed, side, height)
            const dx =
              word === 'great'
                ? 0
                : word === 'NICE'
                  ? (m.outerRadius + m.innerRadius) / 2
                  : m.outerRadius + 7
            const at = 1360 + (delta === 'reverse' ? 0 : delta)
            const target = [M[0] + dx, M[1]]
            if (delta <= 0) fire(1, B, at)
            fire(2, target, 1360)
            if (!(delta <= 0)) fire(1, B, at)
            tick(Math.max(1360, at) + 1)
            const a = state()
            check(
              'matrix-' + word,
              a.counts[word] === 1 &&
                a.counts.bad === +(word === 'bad') &&
                tones.filter((v) => v === word).length === 1 &&
                boosts() === (speed === 'rapid' ? 11 : 1) &&
                inspect().boostFinger === 1 &&
                inspect().balanceFinger === (word === 'bad' ? 2 : undefined),
              [speed, side, height, delta, word, a.counts, tones],
            )
          }
  const selector = el('language')
  for (const option of selector.options) {
    selector.value = option.value
    selector.dispatchEvent(new Event('change'))
    for (const side of ['left', 'right']) {
      setup('rapid', side)
      fire(1, B, 1270)
      fire(2, M, 1270)
      tick(1300)
      check(
        'locale',
        state().counts.great === 1 && !state().counts.bad && boosts() === 11,
        option.value,
      )
    }
  }
  selector.value = 'ja'
  selector.dispatchEvent(new Event('change'))
  setup()
  const pad = box('boost')
  for (let n = 1; n <= Math.floor(pad.height / 2); n++) {
    const pos = [B[0], pad.top - n]
    fire(3, pos, 1210 + n)
    fire(3, pos, 1210 + n, 'up')
    check('01-band', !boosts() && !state().judgment, n)
  }
  const { top, bottom, left, right } = pad
  for (const [x, y, expected] of [
    [left, top, 0],
    [right - 1, bottom - 1, 0],
    [left, B[1], 1],
    [right - 1, B[1], 1],
    [B[0], top, 1],
    [B[0], bottom - 1, 1],
    [right, B[1], 0],
    [B[0], bottom, 0],
    [B[0], innerHeight - 1, 0],
  ]) {
    setup()
    fire(2, [x, y], 1300)
    check('01-edge', boosts() === expected && !state().judgment, [x, y, expected, tones])
  }
  for (const change of [0, 60, 120, 174])
    for (const old of [true, false]) {
      setup()
      el('game').style.height = el('game').style.minHeight = innerHeight - change + 'px'
      tick(1320)
      const current = mid('mark')
      fire(2, old ? M : current, 1340)
      check(
        '09-new',
        state().counts.great === +(!old || Math.abs(M[1] - current[1]) <= m.innerRadius),
        [change, old, M, current, tones],
      )
      el('game').style.height = el('game').style.minHeight = ''
    }
  for (const hz of [30, 60, 120]) {
    setup('fast')
    fire(1, B, 1210)
    fire(2, [innerWidth - M[0], M[1]], 1220)
    fire(2, M, 1221, 'lostpointercapture')
    fire(3, M, 1222)
    check(
      '08-held',
      state().counts.bad === 1 && !state().counts.great && inspect().balanceFinger === 2,
      tones,
    )
    fire(2, M, 1223, 'cancel')
    fire(2, M, 1224)
    fire(2, M, 1222, 'up', 1225)
    fire(2, B, 1226)
    for (let t = 1227; t < 1400; t += 1000 / hz) tick(t)
    check(
      '08-same-frame',
      state().counts.great === 1 &&
        state().counts.bad === 1 &&
        boosts() === 1 &&
        inspect().boostFinger === 1,
      tones,
    )
    tick(state().next * 1000 + 5)
    fire(4, mid('mark'), state().next * 1000 + 10)
    check(
      '08-previous',
      state().counts.great === 2 && tones.filter((v) => v === 'great').length === 2,
      tones,
    )
  }
  for (const t of [0, 1]) {
    setup()
    fire(2, M, D + t, 'down', D + 15)
    tick(D + 451)
    const before = records
    fire(4, M, D - 1, 'down', D + 455)
    tick(D + 1600)
    tick(D + 1900)
    check('04-closed', records === before + 1 && tones.join(' ') === 'start tilt bad end', [
      records,
      before,
      tones,
    ])
  }
  check(
    'coverage',
    checks.locale === 30 && ['great', 'NICE', 'bad'].every((k) => checks['matrix-' + k] === 72),
    checks,
  )
  return { checks, errors }
}
run()
