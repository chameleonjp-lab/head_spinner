// Exercise the actual result DOM, model and encoder with a deterministic clock.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const pw = require('playwright')
const engine = process.argv[2]
const proof = process.argv[3] === 'proof'
const base = 'http://127.0.0.1:3000/'
const folder = '.work/finale'
fs.mkdirSync(folder, { recursive: true })
async function run() {
  const browser = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await browser.newPage({
      locale: 'ja',
      isMobile: true,
      hasTouch: true,
      viewport: { width: 402, height: 874 },
    })
    p.on('pageerror', console.error)
    await p.addInitScript(() => {
      window.ms = 1000
      Object.defineProperty(performance, 'now', { value: () => ms })
      localStorage.setItem('head-spinner.bestTurns', '198')
      localStorage.setItem('head-spinner.bestPoints', '55792')
      window.shared = []
      Object.defineProperty(navigator, 'canShare', { value: () => true })
      Object.defineProperty(navigator, 'share', { value: (data) => shared.push(data) })
      window.cues = 0
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (!this.loop && this.buffer.duration > 0.8) cues++
        return start.apply(this, args)
      }
    })
    await p.route('**/app.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body:
          src.replaceAll('requestAnimationFrame(frame)', 'window.step=frame') +
          `
    window.demo=(spins,score=2343)=>{
      reset(); started(); round={end:{spins,score}};result()
    }
    window.timeUp=(spins)=>{
      show('game')
      started()
      accepted=round=new Round({speed:3,direction:1})
      start=ms
      round.next=Infinity
      round.time=round.limit=20
      round.turns=spins+.07
      round.spins=spins
      round.score=spins*190
      window.ms+=20460
      frame()
    }
    window.state=()=>[screen,round?.end,clock,paused]
    window.delta=d=>{window.ms+=d;frame()}
    window.miss=()=>{
      show('game')
      started()
      accepted=round=new Round({speed:2,direction:1},()=>['right','upper'])
      start=ms
      delta(1210)
      for (const type of ['pointerdown','pointerup']) {
        const e = new PointerEvent(type,{pointerId:1,clientX:201,clientY:340,bubbles:true})
        Object.defineProperty(e,'timeStamp',{value:ms})
        document.elementFromPoint(201,340).dispatchEvent(e)
      }
      frame()
    }
  `,
      })
    })
    async function open(path = '') {
      await p.goto(base + path)
      await p.waitForSelector('#play:enabled')
      await p.evaluate(() => document.fonts.ready)
    }
    const shot = (name) => p.screenshot({ path: folder + '/' + name + '.png' })
    if (proof) {
      await open('.work/base/')
      await p.evaluate(() => demo(12))
      await shot('before')
    }
    await open()
    await shot(engine + '-home')
    await p.tap('#play')
    await shot(engine + '-swipe')
    await p.evaluate(() => miss())
    assert(await p.isVisible('#mark.retry'))
    await shot(engine + '-red')
    await p.evaluate(() => delta(1100))
    assert(await p.isVisible('#mark.missed'))
    await p.evaluate(() => delta(201))
    assert(!(await p.isVisible('#mark')))
    await p.evaluate(() => delta(920))
    assert(await p.isVisible('#result'))
    await p.waitForSelector('#result .share:enabled')
    assert(await p.isVisible('#portrait'))
    assert.equal(await p.textContent('#trivia'), require('../src/trivia/ja.json')[await p.textContent('#resultSpins')] ?? '')
    assert.equal(await p.evaluate(() => cues), 1)
    await p.evaluate(() => {
      window.cues = 0
      timeUp(100)
      delta(2230)
    })
    assert.equal(await p.evaluate(() => cues), 0)
    const prior = await p.evaluate(() => state())
    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delta(21000)
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await p.tap('#resume')
    assert.deepEqual(await p.evaluate(() => state()), prior)
    // Rotate while the finishing dance is visible, then restore portrait.
    await p.evaluate(() => {
      const original = window.matchMedia
      window.matchMedia = (q) => (q.includes('orientation') ? { matches: true } : original(q))
      dispatchEvent(new Event('resize'))
      if (!state()[3] || !resume.hidden) throw Error('landscape should block resume')
      delta(8800)
      window.matchMedia = original
      dispatchEvent(new Event('resize'))
    })
    await p.tap('#resume')
    assert.deepEqual(await p.evaluate(() => state()), prior)
    await p.evaluate(() => delta(2769))
    assert(await p.isVisible('#game'))
    await p.evaluate(() => delta(2))
    assert(await p.isVisible('#result'))
    await p.waitForSelector('#result .share:enabled')
    assert(await p.isVisible('#portrait'))
    assert.equal(await p.textContent('#trivia'), require('../src/trivia/ja.json')[await p.textContent('#resultSpins')] ?? '')
    await p.evaluate(() => {
      delta(30)
      dispatchEvent(new Event('resize'))
    })
    assert.equal(await p.evaluate(() => cues), 1)
    await p.evaluate(async () => {
      const audio = await import('./src/audio.js')
      const volume = document.querySelector('#volume')
      const set = (value) => {
        volume.value = value
        volume.dispatchEvent(new Event('input'))
      }
      set(0)
      audio.playCue(25)
      mute.click()
      set(24)
      audio.playCue(25)
      mute.click()
      if (cues !== 1) throw Error('silent cue played')
    })
    await p.evaluate(() => demo(12))
    await p.waitForSelector('#result .share:enabled')
    await shot(engine + '-after')
    await p.evaluate(() => {
      const encode = HTMLCanvasElement.prototype.toBlob
      HTMLCanvasElement.prototype.toBlob = function (cb, ...args) {
        if (window.block) {
          window.block = false
          window.later = () => encode.call(this, cb, ...args)
        } else encode.call(this, cb, ...args)
      }
      window.block = true
      demo(12, 111)
    })
    await p.waitForFunction(() => !!window.later)
    await p.evaluate(() => demo(120, 222))
    await p.waitForSelector('#result .share:enabled')
    await p.evaluate(() => later())
    await p.waitForTimeout(250)
    await p.tap('#result .share')
    assert.equal(await p.evaluate(() => shared.at(-1).files[0].name), 'head-spinner-222.png')
    await p.evaluate(() => {
      HTMLCanvasElement.prototype.toBlob = (cb) => cb(null)
      demo(9)
    })
    await p.waitForSelector('#result .share:enabled')
    await p.tap('#result .share')
    assert(await p.isVisible('dialog textarea'))
    assert(!(await p.isVisible('dialog img')))
    await open()
    const langs = await p.evaluate(() => Array.from(language.options, (x) => x.value))
    assert.equal(langs.length, 15)
    const errors = []
    for (const [width, height] of [
      [402, 874],
      [320, 568],
      [390, 844],
      [430, 932],
    ]) {
      await p.setViewportSize({ width, height })
      const issues = await p.evaluate(
        async ({ langs, width, height }) => {
          const { languages } = await import('./src/i18n.js')
          const { fitResult } = await import('./src/result.js')
          const { scoreCard } = await import('./src/card.js')
          const { shareText, config } = await import('./src/services.js')
          const errors = []
          const $ = (s) => document.querySelector(s)
          if ($('#result').hidden) demo(12)
          await document.fonts.ready
          for (const lang of langs) {
            language.value = lang
            language.dispatchEvent(new Event('change'))
            const l = languages[lang]
            if (
              language.getAttribute('aria-label') !== l.selector ||
              mute.getAttribute('aria-label') !== l.mute ||
              volume.getAttribute('aria-label') !== l.volume
            )
              errors.push([lang, 'labels'])
            const end = { spins: 1, score: 2343 }
            if (!shareText(l, end).includes('1 ' + l.spinUnit(1))) errors.push([lang, 'plural'])
            if (width === 402) {
              const png = await scoreCard(end, l, config.gameUrl)
              if (!png || png.size < 10000) errors.push([lang, 'png'])
            }
            for (const n of [0, 1, 12, 99, 100, 250, 1000, 12345, 999999]) {
              resultSpins.textContent = n
              const unit = $('.finalTurns span')
              unit.textContent = l.spinUnit(n)
              fitResult()
              const a = resultSpins.getBoundingClientRect(),
                b = unit.getBoundingClientRect()
              if (
                a.left < 0 ||
                a.right >= b.left ||
                b.right > width ||
                b.bottom < a.top ||
                b.top > a.bottom ||
                Math.abs(a.left + b.right - width) > 3 ||
                (lang === 'ja' && getComputedStyle(unit).fontSize !== '22px')
              )
                errors.push([width, lang, n, a.left, b.right])
              const buttons = [...document.querySelectorAll('#result button')].filter(
                (el) => !el.hidden,
              )
              if (
                buttons.length !== 3 ||
                buttons.some(
                  (el) =>
                    el.scrollWidth > el.clientWidth + 1 ||
                    el.getBoundingClientRect().bottom > height + 1 ||
                    el.scrollHeight > el.clientHeight + 1,
                )
              )
                errors.push([width, lang, n, 'buttons'])
            }
          }
          return errors
        },
        { langs, width, height },
      )
      errors.push(...issues)
    }
    console.log(engine, 'matrix', errors.length, errors.slice(0, 10))
    assert.equal(errors.length, 0)
    if (proof) {
      await open()
      await p.setViewportSize({ width: 402, height: 874 })
      for (const spins of process.argv[4] ? [+process.argv[4]] : [12, 120, 250]) {
        await p.evaluate((n) => timeUp(n), spins)
        for (let i = 0; i < 120; i++) {
          if (i) await p.evaluate(() => delta(1000 / 24))
          await p.screenshot({ path: folder + '/' + spins + '-' + i + '.jpg', quality: 87 })
        }
      }
    }
  } finally {
    await browser.close()
  }
}
run()
