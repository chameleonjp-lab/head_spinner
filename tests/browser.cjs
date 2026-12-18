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
    window.starts = []
    localStorage.setItem('head-spinner.name', '"OLD_NAME"')
    Object.defineProperty(performance, 'now', { value: () => ms })
    for (const type of ['pointerdown', 'pointerup', 'pointercancel'])
      document.addEventListener(
        type,
        (e) => Object.defineProperty(e, 'timeStamp', { value: ms }),
        true,
      )
    window.tick = (delta) =>
      new Promise((resolve) => {
        window.ms += delta
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })
  })
  await p.route('**/starts.js', r => r.fulfill({
    contentType:'text/javascript', body:'export function countStart(...args){ window.starts.push(args) }'
  }))
  const ev = (delta) => p.evaluate((d) => tick(d), delta)
  const shown = (s) => p.isVisible(s)
  const checkShare = async () => {
    const text = await p.inputValue('dialog textarea')
    const intent = new URL(await p.getAttribute('dialog a[target="_blank"]', 'href'))
    assert(text.endsWith('\n#ヘッドスピナー\nhttps://chameleonjp.com/head_spinner/'))
    assert.equal(text, intent.searchParams.get('text') + '\n' + intent.searchParams.get('url'))
  }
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
  const stats = () => p.evaluate(() => starts.length)
  const hit = async (offset = 0) => {
    const r = await p.locator('#mark').boundingBox()
    assert(r)
    await p.touchscreen.tap(r.x + r.width / 2 + offset, r.y + r.height / 2)
    await ev(0)
  }
  const text = (s) => p.textContent(s)
  await p.goto(base)
  await p.waitForSelector('#play:enabled')
  assert.equal(await p.locator('#name,.rank,#board,#status').count(), 0)
  assert(!(await p.textContent('body')).includes('OLD_NAME'))
  await ev(100)
  for (const [width, height] of sizes) {
    console.log(engine, width, height)
    await p.setViewportSize({ width, height })
    await ev(100)
    const main = width === 402 && height === 874
    if (main) {
      await snap('home')
      await p.setViewportSize({ width, height: 520 })
      await ev(0)
      await p.setViewportSize({ width, height })
      await ev(0)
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
      assert.deepEqual(await stats(), 0)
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
      assert.deepEqual(await stats(), 1)
      assert(
        await p.evaluate(() => document.activeElement === document.querySelector('#result h2')),
      )
      await snap('result')
      await press('#result .share')
      assert((await p.getAttribute('textarea', 'aria-label')).includes('コピー'))
      assert((await p.inputValue('textarea')).includes(await text('#result output')))
      await checkShare()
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
    await checkShare()
    await p.tap('dialog > button')
  }
  await p.selectOption('#language', 'ja')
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
    const after = await stats()
    assert.equal(after, before + 1)
    await press('#again')
  }
  await swipe()
  await p.reload()
  await p.waitForSelector('#play:enabled')
  assert.deepEqual(await stats(), 0)
  assert(+(await text('#home strong')) > 0)
  await press('#home .share')
  await ev(0)
  assert(await shown('dialog textarea'))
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
