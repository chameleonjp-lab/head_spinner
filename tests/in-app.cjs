// Simulate toolbar changes and interruptions without contacting X or the lab.
// Synthetic pointer sequences cannot verify native browser gesture arbitration.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const engine = process.argv[2]
const base = 'http://127.0.0.1:3000'

async function run() {
  const browser = await require('playwright')[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const page = await browser.newPage({ isMobile: true, hasTouch: true, locale: 'ja',
      viewport: { width: 402, height: 874 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => {
      const u = new URL(route.request().url())
      if (u.origin !== base) { errors.push(u.hostname); return route.abort() }
      const js = body => route.fulfill({ contentType: 'text/javascript', body })
      if (u.pathname === '/src/starts.js') return js('export function countStart(id){ window.ids.push(id) }')
      if (u.pathname === '/src/stage.js') return js('export async function stage(){return ()=>true}')
      if (u.pathname === '/src/app.js') return js(fs.readFileSync('src/app.js', 'utf8')
        .replaceAll('requestAnimationFrame(frame)', 'window.tick=frame') +
        '\nwindow.readRound=()=>round')
      return route.continue()
    })
    await page.addInitScript(() => {
      localStorage.setItem('head-spinner.mute', 'true')
      window.ms = 5000
      window.ids = []
      Object.defineProperty(performance, 'now', { value: () => ms })
      Element.prototype.setPointerCapture = () => {}
      window.fire = (type, x, id = 1, y = 245) => {
        const e = new PointerEvent(type, { pointerId: id, isPrimary: id === 1,
          pointerType: 'touch', bubbles: true, button: 0, clientX: x, clientY: y })
        Object.defineProperty(e, 'timeStamp', { value: ms })
        document.getElementById('arena').dispatchEvent(e)
      }
      window.open = () => { throw new DOMException('Blocked', 'NotAllowedError') }
    })
    const load = async () => {
      await page.goto(base)
      await page.waitForSelector('#play:enabled')
    }
    await load()
    const picker = page.locator('#language')
    const buttonText = page.locator('.language-control > span')
    assert.equal(await picker.locator('option').count(), 15)
    await page.setViewportSize({ width: 320, height: 568 })
    assert.equal(await buttonText.textContent(), '🌏Language')
    assert(await buttonText.isVisible())
    assert(await picker.evaluate(el => {
      const r = el.getBoundingClientRect()
      const audio = el.closest('header').querySelector('div').getBoundingClientRect()
      return r.height >= 44 && r.left >= 0 && r.right <= audio.left &&
        document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el
    }))
    await picker.selectOption('en')
    assert.equal(await page.locator('html').getAttribute('lang'), 'en')
    assert.equal(await page.getByRole('combobox', { name: 'Language', exact: true }).count(), 1)
    assert.equal(await buttonText.textContent(), '🌏Language')
    await picker.selectOption('ja')
    assert.equal(await page.locator('html').getAttribute('lang'), 'ja')
    assert.equal(await page.getByRole('combobox', { name: 'Language（言語）', exact: true }).count(), 1)
    assert.equal(await buttonText.textContent(), '🌏Language')
    await page.setViewportSize({ width: 402, height: 874 })
    await page.click('#home .share')
    assert.match(await page.inputValue('dialog textarea'), /#ヘッドスピナー\nhttps:\/\/chameleonjp\.com\/head_spinner\/$/)
    await page.click('dialog > button')
    await page.click('#play')
    await page.evaluate(() => {
      const down = () => { ms += 50; fire('pointerdown', 60) }
      const up = () => { ms += 125; fire('pointerup', 261) }
      down()
      fire('pointercancel', 200)
      up()
      down()
      fire('pointerdown', 190, 2)
      dispatchEvent(new Event('resize'))
      up()
      fire('pointerup', 260, 2)
      down()
      dispatchEvent(new Event('pagehide'))
      document.getElementById('resume').click()
      up()
      down()
      dispatchEvent(new Event('blur'))
      up()
      down()
      document.getElementById('arena').style.width = '90%'
      up() // no resize notification
      document.getElementById('arena').style.width = ''
      const capture = Element.prototype.setPointerCapture
      Element.prototype.setPointerCapture = () => { throw Error('capture lost') }
      down()
      up()
      Element.prototype.setPointerCapture = capture
      down()
      fire('lostpointercapture', 240) // no up follows this lost contact
    })
    assert.equal(await page.evaluate(() => ids.length), 0)
    await page.evaluate(() => {
      ms += 100
      fire('pointerdown', 60)
      dispatchEvent(new Event('resize'))
      ms += 125
      fire('pointerup', 261)
      fire('pointerup', 261)
    })
    assert.equal(await page.evaluate(() => ids.length), 1)

    for (const [width, tall, short] of [[402,874,650], [390,844,600], [320,568,480], [430,932,700]]) {
      await page.setViewportSize({ width, height: tall })
      await load()
      await page.click('#play')
      const sign = width === 390 || width === 430 ? -1 : 1
      await page.evaluate(x => {
        fire('pointerdown', x)
        ms += 60
        fire('pointermove', x + 10)
      }, width * (sign === 1 ? .25 : .75))
      await page.setViewportSize({ width, height: short })
      await page.evaluate(x => {
        ms += 65
        fire('pointerup', x)
      }, width * (sign === 1 ? .75 : .25))
      const info = await page.evaluate(() => {
        const button = document.getElementById('boost')
        const rect = button.getBoundingClientRect()
        return { starts: ids.length, speed: readRound()?.speed, direction: readRound()?.direction,
          visible: !button.hidden && rect.bottom <= innerHeight && rect.height >= 44 &&
            document.elementFromPoint(rect.left + rect.width/2, rect.top + rect.height/2) === button }
      })
      assert.equal(info.starts, 1)
      assert.equal(info.direction, sign)
      assert(Math.abs(info.speed - 2.4) < 1e-6, JSON.stringify(info))
      assert(info.visible, JSON.stringify(info))
      await page.evaluate(() => { ms += 1210; tick() })
      await page.setViewportSize({ width, height: tall })
      await page.evaluate(() => {
        ms += 10
        tick()
        const m = document.getElementById('mark').getBoundingClientRect()
        ms += 10
        fire('pointerdown', m.left + m.width/2, 1, m.top + m.height/2)
        fire('pointerup', m.left + m.width/2, 1, m.top + m.height/2)
        ms += 10
        tick()
      })
      assert.deepEqual(await page.evaluate(() => [ids.length, readRound().counts.great, readRound().counts.bad]), [1,1,0])
      console.log(engine, width, tall, short, info)
    }
    // Keep the layout viewport unchanged. Only the simulated visible area shrinks.
    await page.addInitScript(() => {
      const view = Object.assign(new EventTarget(), { height: 932, scale: 1 })
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: view })
    })
    await load()
    await page.click('#play')
    const visual = await page.evaluate(() => {
      const box = () => document.getElementById('game').getBoundingClientRect()
      const limit = (height, scale = 1) => {
        visualViewport.height = height
        visualViewport.scale = scale
        visualViewport.dispatchEvent(new Event('resize'))
      }
      fire('pointerdown', 50)
      limit(620, 2)
      limit(932)
      ms += 125
      fire('pointerup', 255)
      const zoomStarts = ids.length
      fire('pointerdown', 50)
      limit(670)
      limit(620)
      ms += 125
      fire('pointerup', 255)
      const bottom = document.getElementById('boost').getBoundingClientRect().bottom
      const compact = box().height
      limit(932)
      return [zoomStarts, ids.length, bottom <= 620, compact, box().height]
    })
    assert.deepEqual(visual, [0, 1, true, 620, 932])
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}
run()
