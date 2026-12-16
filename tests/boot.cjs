const assert = require('node:assert/strict')
const pw = require('playwright')
async function run(engine) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await b.newPage({
      viewport: { width: 320, height: 568 },
      locale: 'ja',
      isMobile: true,
      hasTouch: true,
    })
    p.setDefaultTimeout(13000)
    await p.addInitScript(() => {
      const mode = sessionStorage.testMode
      sessionStorage.removeItem('testMode')
      if (mode === 'stall') {
        const fetch = window.fetch
        window.fetch = async (url, options) => {
          const response = await fetch(url, options)
          if (String(url).endsWith('head.bin')) {
            const bytes = await response.arrayBuffer()
            response.arrayBuffer = () =>
              new Promise((resolve) => {
                window.deliver = () => resolve(bytes)
              })
          }
          return response
        }
      }
      if (mode === 'draw')
        WebGL2RenderingContext.prototype.drawElements = function () {
          this.enable(-1) // INVALID_ENUM without a JS exception or context loss
        }
      if (mode === 'webgl') HTMLCanvasElement.prototype.getContext = () => null
    })
    await p.goto('http://127.0.0.1:3000/')
    await p.waitForSelector('#play:enabled')
    for (const lang of await p
      .locator('option')
      .evaluateAll((options) => options.map((o) => o.value))) {
      await p.selectOption('#language', lang)
      assert.notEqual(
        await p.getAttribute('#mute', 'aria-label'),
        await p.getAttribute('#volume', 'aria-label'),
      )
      assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
      assert(
        await p.evaluate(() => {
          const link = document.querySelector('.lab')
          const box = link.getBoundingClientRect()
          return (
            box.left >= 0 &&
            box.right <= innerWidth &&
            link.scrollWidth <= link.clientWidth &&
            link.scrollHeight <= link.clientHeight &&
            box.bottom <= innerHeight + 1
          )
        }),
        lang,
      )
    }
    await p.selectOption('#language', 'ja')
    assert((await p.textContent('small')).includes('この端末'))
    for (const [path, mode] of [
      ['app.js', '404'],
      ['game.js', '404'],
      ['app.js', 'throw'],
      ['app.js', 'stall'],
      ['stage.js', 'stall'],
      ['game.js', 'slow'],
    ]) {
      let deliver
      const waiting = new Promise((resolve) => (deliver = resolve))
      await p.route(
        '**/src/' + path,
        async (route) => {
          if (mode === '404') return route.fulfill({ status: 404, body: '' })
          if (mode === 'throw')
            return route.fulfill({ contentType: 'text/javascript', body: 'throw Error("init")' })
          await waiting
          await route.continue()
        },
        { times: 1 },
      )
      await p.reload({ waitUntil: 'domcontentloaded' })
      assert(await p.isDisabled('#play'))
      if (mode === 'slow') {
        await p.waitForTimeout(1500)
        deliver()
      } else {
        await p.waitForSelector('#error', { timeout: 18000 })
        deliver()
        await p.waitForTimeout(400)
        assert(
          await p.evaluate(
            () =>
              document.querySelector('#home').inert &&
              document.activeElement === document.querySelector('#error button'),
          ),
        )
        assert(await p.isDisabled('#play'))
        assert.equal(await p.locator('#studio i').count(), 0)
        await p.evaluate(() => {
          const b = document.querySelector('#error button')
          b.click()
          b.click()
        })
      }
      await p.waitForSelector('#play:enabled')
      assert.equal(await p.locator('#studio i').count(), 6)
    }
    for (const [mode, message] of [
      ['stall', '通信'],
      ['corrupt', '破損'],
      ['webgl', '3D'],
      ['draw', '3D'],
    ]) {
      if (mode === 'corrupt')
        await p.route('**/head.bin', (route) => route.fulfill({ body: 'bad mesh' }), { times: 1 })
      await p.evaluate((mode) => (sessionStorage.testMode = mode), mode)
      await p.reload({ waitUntil: 'domcontentloaded' })
      if (mode === 'stall') {
        await p.waitForSelector('#preparing')
        assert(await p.isDisabled('#play'))
      }
      await p.waitForSelector('#error')
      assert((await p.textContent('#error')).includes(message))
      assert(
        await p.evaluate(
          () =>
            document.querySelector('#home').inert &&
            document.activeElement === document.querySelector('#error a:not([hidden]), #error button'),
        ),
      )
      if (mode === 'stall') {
        await p.evaluate(() => deliver())
        await p.waitForTimeout(200)
        assert.equal(await p.locator('#studio i').count(), 0)
      }
      assert(await p.isDisabled('#play'))
      await p.tap('#error button')
      await p.waitForSelector('#play:enabled')
      assert.equal(await p.locator('#studio i').count(), 6)
    }
    for (const failure of ['lost', 'draw']) {
      await p.tap('#play')
      await p.mouse.move(55, 310)
      await p.mouse.down()
      await p.mouse.move(250, 310)
      await p.waitForTimeout(100)
      await p.mouse.up()
      await p.waitForSelector('#boost')
      await p.waitForSelector('#boost', { state: 'hidden' })
      await p.evaluate((failure) => {
        const canvas = document.querySelector('canvas')
        if (failure === 'lost') canvas.dispatchEvent(new Event('webglcontextlost'))
        else
          canvas.getContext('webgl2').drawElements = function () {
            this.enable(-1)
          }
      }, failure)
      await p.waitForSelector('#error')
      await p.waitForTimeout(1200)
      assert.equal(await p.evaluate(() => localStorage.getItem('head-spinner.bestPoints')), null)
      await p.tap('#error button')
      await p.waitForSelector('#play:enabled')
    }
    console.log(engine, 'boot PASS')
  } finally {
    await b.close()
  }
}
run(process.argv[2])
