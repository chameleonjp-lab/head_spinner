// Drive a complete timed game through the UI without posting to any app.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const pw = require('playwright')
async function run(engine) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await b.newPage({
      viewport: { width: 402, height: 874 },
      locale: 'ja',
      isMobile: true,
      hasTouch: true,
    })
    const errors = [],
      music = []
    p.on('pageerror', (e) => errors.push(e))
    p.on('request', (r) => {
      if (r.url().endsWith('.mp3')) music.push(r.url().split('/').pop())
    })
    await p.addInitScript(() => {
      window.ms = 1000
      Object.defineProperty(performance, 'now', { value: () => ms })
      Element.prototype.setPointerCapture = () => {}
      localStorage.setItem('head-spinner.best', '99999')
      window.shared = []
      window.audioLog = []
      const proto = AudioBufferSourceNode.prototype
      const start = proto.start,
        stop = proto.stop
      proto.start = function (...args) {
        if (this.loop) audioLog.push(['start', this.buffer.duration, args[1]])
        return start.apply(this, args)
      }
      proto.stop = function (...args) {
        if (this.loop) audioLog.push(['stop'])
        return stop.apply(this, args)
      }
      Object.defineProperty(navigator, 'canShare', {
        value: (data) => data.files[0].type === 'image/png' && !window.unsupported,
      })
      Object.defineProperty(navigator, 'share', {
        value: async ({ files, text }) => {
          if (window.cancel) throw new DOMException('cancel', 'AbortError')
          shared.push({ file: files[0], text, count: files.length })
        },
      })
    })
    await p.route('**/app.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body: src.replaceAll('requestAnimationFrame(frame)', 'window.step = frame'),
      })
    })
    await p.goto('http://127.0.0.1:3000/')
    await p.waitForSelector('#play:enabled')
    assert.equal(await p.textContent('#home strong'), '0')
    await p.evaluate(() => {
      Math.random = () => 0.1
      const el = (id) => document.getElementById(id)
      window.fire = (id, type, x, y) => {
        const event = new PointerEvent('pointer' + type, {
          clientX: x,
          clientY: y,
          pointerId: 1,
          isPrimary: true,
          bubbles: true,
        })
        Object.defineProperty(event, 'timeStamp', { value: ms })
        el(id).dispatchEvent(event)
      }
      window.launch = () => {
        fire('arena', 'down', 45, 340)
        window.ms += 90
        fire('arena', 'up', 340, 340)
        window.originMs = ms
      }
      window.tick = (t) => {
        window.ms = originMs + t
        step()
      }
      window.playTo = (to) => {
        while (ms < originMs + to && !el('game').hidden) {
          tick(ms + 180 - originMs)
          if (el('boost').hidden) continue
          if (!el('mark').hidden) {
            const box = el('mark').getBoundingClientRect()
            const x = box.left + box.width / 2,
              y = box.top + box.height / 2
            fire('arena', 'down', x, y)
            fire('arena', 'up', x, y)
          } else {
            fire('boost', 'down', 200, 810)
            fire('boost', 'up', 200, 810)
          }
        }
        return [
          el('timer').textContent,
          el('turns').textContent,
          !el('sparks').hidden,
          !el('bonus').hidden,
        ]
      }
    })
    const snap = (name) => p.screenshot({ path: '.work/' + engine + '-' + name + '.png' })
    await p.tap('#play')
    assert.equal(await p.textContent('#timer'), '20.0')
    await p.evaluate(() => launch())
    await p.waitForFunction(() => audioLog.length > 0, null, { timeout: 8000 })
    assert.deepEqual(music, ['east-side.mp3'])
    await p.evaluate(() => {
      tick(450)
      window.beforePause = document.getElementById('timer').textContent
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      window.ms += 5000
      window.originMs += 5000
      step()
      delete document.hidden
    })
    await p.tap('#resume')
    assert(await p.evaluate(() => beforePause === document.getElementById('timer').textContent))
    assert.deepEqual(await p.evaluate(() => audioLog.map((x) => x[0])), ['start', 'stop', 'start'])
    assert.equal(await p.evaluate(() => playTo(1400)[2]), false)
    const first = await p.evaluate(() => playTo(2050))
    assert(+first[1] >= 10 && first[2])
    await snap('first')
    // 19 turns at 3.51 s: the first burst must have cleared before turn 20.
    assert.deepEqual((await p.evaluate(() => playTo(3500))).slice(1, 3), ['19', false])
    const extension = await p.evaluate(() => {
      while (+document.getElementById('turns').textContent < 100 && ms < originMs + 20500) {
        const view = playTo(ms - originMs + 180)
        if (view[3]) return view
        if (document.getElementById('game').hidden) break
      }
    })
    console.log('100th turn', extension)
    assert(extension && extension[2] && extension[3])
    await snap('bonus')
    await p.evaluate(() => playTo(20100))
    assert(await p.isVisible('#game'))
    await p.evaluate(() => {
      playTo(25000)
      tick(25449)
    })
    assert(await p.isVisible('#game'))
    assert.equal(await p.textContent('#timer'), '0.0')
    await p.evaluate(() => tick(25450))
    assert(await p.isVisible('#result'))
    await p.waitForSelector('#result .share:enabled')
    assert.equal(await p.locator('#result .lab').count(), 0)
    assert.equal(await p.locator('#board,.rank,#status').count(), 0)
    const score = await p.textContent('#result output'),
      spins = await p.textContent('#resultSpins')
    assert(+spins > 100 && +score > +spins * 100)
    assert.equal(await p.textContent('#result strong'), score)
    assert.equal(await p.evaluate(() => audioLog.at(-1)[0]), 'stop')
    await snap('timed')
    await p.tap('#result .share')
    const receipt = await p.evaluate(async () => {
      const { file, count, text } = shared[0]
      const bytes = new Uint8Array(await file.arrayBuffer())
      const read = (n) => new DataView(bytes.buffer).getUint32(n)
      return { count, name: file.name, type: file.type, w: read(16), h: read(20), text }
    })
    console.log(receipt)
    assert.deepEqual(receipt, {
      count: 1,
      name: 'head-spinner-' + score + '.png',
      type: 'image/png',
      w: 1200,
      h: 630,
      text:
        'ヘッドスピナー\n' +
        spins +
        ' 回転 · ' +
        score +
        ' 点\n#ヘッドスピナー\nhttps://chameleonjp.com/head_spinner/',
    })
    const png = await p.evaluate(
      () =>
        new Promise((resolve) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.readAsDataURL(shared[0].file)
        }),
    )
    fs.writeFileSync('.work/' + engine + '-card.png', Buffer.from(png, 'base64'))
    await p.evaluate(() => (window.cancel = true))
    await p.tap('#result .share')
    assert(!(await p.isVisible('dialog')))
    await p.evaluate(() => (window.unsupported = true))
    await p.tap('#result .share')
    assert(await p.isVisible('dialog a[download]'))
    assert.equal(await p.getAttribute('dialog a[download]', 'download'), receipt.name)
    await p.tap('dialog > button')
    await p.evaluate(() => (Math.random = () => 0.9))
    await p.tap('#again')
    assert.equal(await p.textContent('#timer'), '20.0')
    assert.equal(await p.textContent('#turns'), '0')
    assert(!(await p.isVisible('#sparks')))
    await p.evaluate(() => launch())
    await p.waitForFunction(() => audioLog.length >= 5, null, { timeout: 8000 })
    assert.deepEqual(music, ['east-side.mp3', 'block-party.mp3'])
    console.log(await p.evaluate(() => audioLog))
    assert.deepEqual(errors, [])
    console.log(engine, 'timed UI, audio, share PASS')
  } finally {
    await b.close()
  }
}
run(process.argv[2])
