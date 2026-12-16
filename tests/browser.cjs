const assert = require('node:assert/strict')
const pw = require('playwright')
const fs = require('node:fs')
const base = process.env.BASE_URL || 'http://127.0.0.1:3000/'
const sizes = [
  [402, 874],
  [320, 568],
  [390, 844],
  [430, 932],
  [402, 700],
]
async function run(engine) {
  const browser = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  console.log(engine, browser.version())
  const errors = []
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    locale: 'ja',
    viewport: { width: 402, height: 874 },
  })
  p.setDefaultTimeout(6500)
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e)
  })
  p.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text())
  })
  await p.addInitScript(() => {
    // Simulate a blocked popup without sending any requests to X.
    window.open = () => null
    Object.defineProperty(navigator, 'canShare', { value: () => false })
    window.ms = 0
    Object.defineProperty(performance, 'now', { value: () => ms })
    for (const type of ['pointerdown', 'pointerup', 'pointercancel'])
      document.addEventListener(
        type,
        (e) => Object.defineProperty(e, 'timeStamp', { value: ms }),
        true,
      )
    window.calls = { start: [], submit: [], top: 0, stored: new Set() }
    window.pending = []
    window.tick = (delta) =>
      new Promise((resolve) => {
        window.ms += delta
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })
  })
  await p.route('**/services.js', async (route) => {
    const src = fs.readFileSync('src/services.js', 'utf8')
    await route.fulfill({
      contentType: 'text/javascript',
      body:
        src +
        `
   config.api={
    start:payload=>calls.start.push(payload),
    submit:async payload=>{
     calls.submit.push(payload)
     calls.stored.add(payload.submission_id)
     if(calls.submit.length===1)throw Error('offline after commit')
     if(window.defer)await new Promise(resolve=>pending.push(resolve))
    },
    top:async()=>{
      calls.top++
      if(window.failList)throw Error()
      if(window.delayList)await new Promise(resolve=>window.returnList=resolve)
      return Array.from({length:34},(_,i)=>({name:i===0?'<b>Ω</b>':'player'+i,score:i>=29&&i<=31?5:34-i}))
    }
   }`,
    })
  })
  const ev = (delta) => p.evaluate((d) => tick(d), delta)
  const shown = (s) => p.isVisible(s)
  const snap = async (name) => p.screenshot({ path: '.work/' + engine + '-' + name + '.png' })
  const press = async (s) => {
    await p.tap(s)
    await ev(0)
  }
  const swipe = async (dx = 150, dy = 0) => {
    await p.mouse.move(155, 310)
    await p.mouse.down()
    await p.mouse.move(155 + dx, 310 + dy)
    await ev(100)
    await p.mouse.up()
    await ev(0)
  }
  const stats = () => p.evaluate(() => [calls.start.length, calls.submit.length, calls.stored.size])
  const hit = async (offset = 0) => {
    const r = await p.locator('#mark').boundingBox()
    assert(r)
    await p.touchscreen.tap(r.x + r.width / 2 + offset, r.y + r.height / 2)
    await ev(0)
  }
  const text = (s) => p.textContent(s)
  await p.goto(base)
  await p.waitForSelector('#play:enabled')
  await ev(100)
  for (const [width, height] of sizes) {
    console.log(engine, width, height)
    await p.setViewportSize({ width, height })
    await ev(100)
    const main = width === 402 && height === 874
    if (main) {
      await snap('home')
      await p.focus('#name')
      await p.setViewportSize({ width, height: 520 })
      await ev(0)
      await p.fill('#name', 'Test')
      assert.equal(await p.inputValue('#name'), 'Test')
      await p.setViewportSize({ width, height })
      await ev(0)
      await p.fill('#name', '   ')
      await p.tap('#mute')
      await p.evaluate(() => {
        const v = document.querySelector('#volume')
        v.value = 0
        v.dispatchEvent(new Event('input'))
      })
      await p.reload()
      await p.waitForSelector('#play:enabled')
      assert.equal(await p.inputValue('#volume'), '0')
      assert.equal(await p.getAttribute('#mute', 'aria-pressed'), 'true')
      const mutedIcon = await p.innerHTML('#mute')
      await p.tap('#mute')
      assert.notEqual(await p.innerHTML('#mute'), mutedIcon)
      assert.equal(await p.getAttribute('#mute', 'aria-pressed'), 'false')
      await p.evaluate(() => {
        const v = document.querySelector('#volume')
        v.value = 24
        v.dispatchEvent(new Event('input'))
      })
      await p.fill('#name', '   ')
    }
    if (width === 320) await p.selectOption('#language', 'de')
    if (width === 390) await p.selectOption('#language', 'ja')
    await press('#play')
    await ev(10000)
    assert.equal(await text('#hud output'), '0')
    assert(!(await shown('#boost')))
    if (main) {
      await snap('wait')
      await p.touchscreen.tap(160, 350)
      await swipe(12)
      await swipe(0, 100)
      assert.deepEqual(await stats(), [0, 0, 0])
    }
    await swipe(width === 390 ? -125 : 130)
    assert(await shown('#boost'))
    const { y, height: h } = await p.locator('#boost').boundingBox()
    assert(y + h <= height)
    await ev(350)
    await press('#boost')
    if (width === 430) {
      await p.mouse.move(155, 310)
      await p.mouse.down()
    }
    await ev(1050)
    if (width === 430) await p.mouse.up()
    assert(await shown('#mark'))
    // Observe the actual WebGL output after a screen capture, before compositing.
    await snap('tilt-' + width + 'x' + height)
    const coverage = await p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => {
            const c = document.querySelector('canvas'),
              gl = c.getContext('webgl2')
            const pixels = new Uint8Array(c.width * c.height * 4)
            gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
            let count = 0
            for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) count++
            resolve(count / (c.width * c.height))
          }),
        ),
    )
    assert(coverage > 0.03, 'dancer coverage ' + coverage)
    if (main) {
      await snap('lean')
      // Two overlapping boost contacts and a slide onto the arena must
      // never become a balance attempt, even if the first finger lifts.
      await p.evaluate(() => {
        const fire = (id, type, el) =>
          el.dispatchEvent(
            new PointerEvent(type, {
              pointerId: id,
              clientX: el.getBoundingClientRect().left + 40,
              clientY: el.getBoundingClientRect().top + 30,
              pointerType: 'touch',
              isPrimary: id === 71,
              bubbles: true,
            }),
          )
        const pad = document.querySelector('#boost'),
          a = document.querySelector('#arena')
        fire(71, 'pointerdown', pad)
        fire(72, 'pointerdown', pad)
        fire(71, 'pointermove', a)
        fire(71, 'pointerup', a)
        fire(72, 'pointermove', a)
        fire(72, 'pointerup', a)
      })
      await ev(60)
      assert(!['バッド！', 'グレイト！', 'ナイス！'].includes(await text('#judge')))
      const frozen = await p.getAttribute('#mark', 'style')
      await p.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await ev(12000)
      await p.evaluate(() => {
        delete document.hidden
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await press('#resume')
      assert.equal(await p.getAttribute('#mark', 'style'), frozen)
      await p.setViewportSize({ width: 874, height: 402 })
      await ev(0)
      await p.waitForSelector('#paused')
      await p.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true })
        document.dispatchEvent(new Event('visibilitychange'))
        document.querySelector('#resume').click()
      })
      await ev(20000)
      await p.evaluate(() => {
        delete document.hidden
        document.dispatchEvent(new Event('visibilitychange'))
      })
      assert(await shown('#paused'))
      await p.setViewportSize({ width, height })
      await ev(0)
      await press('#resume')
      assert.equal(await p.getAttribute('#mark', 'style'), frozen)
      await hit(60)
      assert.equal(await text('#judge'), 'バッド！')
    }
    await hit(width === 390 ? 34 : 0)
    assert.equal(await text('#judge'), width === 390 ? 'ナイス！' : width === 320 ? 'Klasse!' : 'グレイト！')
    if (main) await snap('great')
    await ev(1850)
    await ev(1550)
    await ev(1100)
    assert(await shown('#result'))
    if (main) {
      assert.deepEqual(await stats(), [1, 0, 0])
      assert.equal(await p.locator('#board div').count(), 32)
      assert.equal(await text('#board div:last-child bdi'), '30')
      assert.equal(await p.locator('#board b').count(), 0)
      assert(
        await p.evaluate(() => document.activeElement === document.querySelector('#result h2')),
      )
      await snap('result')
      await press('#result .share')
      assert((await p.getAttribute('textarea', 'aria-label')).includes('コピー'))
      assert((await p.inputValue('textarea')).includes(await text('#result output')))
      await p.tap('dialog > button')
    }
    await press('#back')
  }
  for (const id of await p
    .locator('option')
    .evaluateAll((options) => options.map((o) => o.value))) {
    await p.selectOption('#language', id)
    assert.equal(await p.getAttribute('html', 'lang'), id)
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
    await p.tap('#home .share')
    assert((await p.inputValue('textarea')).endsWith('\nhttps://chameleonjp.com/head_spinner/'))
    await p.tap('dialog > button')
  }
  await p.selectOption('#language', 'ja')
  await p.fill('#name', ' Kai ')
  await press('#play')
  for (let i = 0; i < 11; i++) {
    console.log(engine, 'round', i)
    assert.equal(await text('#hud output'), '0')
    const before = await stats()
    await swipe()
    if (i === 3) {
      const { x, y } = await p.locator('#boost').boundingBox()
      await p.mouse.move(x + 50, y + 20)
      await p.mouse.down()
      await ev(500)
      await p.mouse.up()
      await ev(800)
      await ev(1100)
    } else {
      await ev(1300)
      await ev(1100)
    }
    await ev(1200)
    assert(await shown('#result'))
    assert.equal(await p.locator('canvas:not(#portrait)').count(), 4)
    assert.equal(await p.locator('#result canvas#portrait').count(), 1)
    if (i === 0) {
      await press('#status button')
      assert(
        await p.evaluate(
          () =>
            JSON.stringify(calls.submit[0]) === JSON.stringify(calls.submit[1]) &&
            calls.submit[0].name === 'Kai',
        ),
      )
      assert.equal((await stats())[2], 1)
      await p.evaluate(() => (window.defer = true))
    }
    if (i === 1) await p.evaluate(() => (window.defer = false))
    if (i === 2) {
      await p.evaluate(() => pending.shift()())
      await ev(0)
      assert.equal(await text('#status'), '送信済み')
    }
    const after = await stats()
    assert.equal(after[0], before[0] + 1)
    assert.equal(after[2], before[2] + 1)
    await press('#again')
  }
  await swipe()
  await p.reload()
  await p.waitForSelector('#play:enabled')
  assert.deepEqual(await stats(), [0, 0, 0])
  assert.equal(await p.inputValue('#name'), ' Kai ')
  assert(+(await text('#home strong')) > 0)
  await p.evaluate(() => (window.failList = true))
  await press('#home .rank')
  assert(await shown('dialog p button'))
  await p.evaluate(() => (window.failList = false))
  await press('dialog p button')
  assert.equal(await p.locator('dialog p div').count(), 32)
  await p.tap('dialog > button')
  await p.evaluate(() => (window.delayList = true))
  await press('#home .rank')
  await p.tap('dialog > button')
  await press('#home .share')
  await p.evaluate(() => window.returnList())
  await ev(0)
  assert(await shown('dialog textarea'), 'A delayed ranking replaced the share text')
  await p.tap('dialog > button')
  // Simulate a model fetch failure and then recover through the visible button.
  await p.route('**/head.bin', (route) => route.fulfill({ status: 503, body: '' }), { times: 1 })
  await p.reload()
  await p.waitForSelector('#error')
  assert(await p.isDisabled('#play'))
  await p.tap('#error button')
  await p.waitForSelector('#play:enabled')
  assert.deepEqual(errors, [])
  await browser.close()
  console.log(engine, 'PASS')
}
fs.mkdirSync('.work', { recursive: true })
;(async () => {
  for (const engine of process.argv.slice(2).length
    ? process.argv.slice(2)
    : ['chromium', 'webkit'])
    await run(engine)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
