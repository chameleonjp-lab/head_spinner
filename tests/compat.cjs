const assert = require('node:assert/strict')
const engine = process.argv[2]
const base = 'http://127.0.0.1:3000/'
async function run() {
  const b = await require('playwright')[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    for (const missing of ['all', 'venue', 'portrait']) {
      const page = await b.newPage({ viewport: { width: 402, height: 874 },
        locale: 'ja', isMobile: true, hasTouch: true, serviceWorkers: 'block' })
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      await page.route('**/*', async r => {
        const url = r.request().url()
        if (!url.startsWith(base)) return r.abort()
        if (url === base + 'src/app.js') {
          const s = await (await r.fetch()).text()
          return r.fulfill({ contentType: 'text/javascript', body:
            s.replaceAll('requestAnimationFrame(frame)', 'window.step=frame') +
            '\nwindow.inspect = () => accepted' })
        }
        return r.continue()
      })
      await page.addInitScript(which => {
        localStorage.setItem('head-spinner.mute','true')
        const get = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
          if (type === 'webgl2' && (which === 'all' ||
              (which === 'venue' && this.id === 'venue') ||
              (which === 'portrait' && !this.isConnected))) return null
          return get.call(this, type, ...args)
        }
        window.ms = 1000
        Object.defineProperty(performance, 'now', { value: () => ms })
        Element.prototype.setPointerCapture = () => {}
        window.sent = []
        Object.defineProperty(navigator, 'canShare', { value: () => true })
        Object.defineProperty(navigator, 'share', { value: async data => {
          window.sent.push(data)
          if (data.text) throw new DOMException('Cancelled', 'AbortError')
        } })
      }, missing)
      await page.goto(base)
      await page.waitForSelector('#play:enabled')
      const state = await page.evaluate(() => {
        const mid = el => {
          const b = el.getBoundingClientRect()
          return [b.x + b.width/2, b.y + b.height/2]
        }
        function touch(type, id, t, x, y) {
          window.ms = t
          const e = new PointerEvent('pointer'+type, { pointerId:id, pointerType:'touch',
            clientX:x, clientY:y, isPrimary:id === 1, bubbles:true, button:0 })
          Object.defineProperty(e, 'timeStamp', { value: t })
          document.elementFromPoint(x,y).dispatchEvent(e)
        }
        const dancer = document.querySelector('#studio canvas')
        const pixels = c => {
          const g = c.getContext('2d')
          if (!g) return null
          return g.getImageData(0,0,c.width,c.height).data.filter((v,i) => i%4===3 && v).length
        }
        const hero = pixels(dancer), room = pixels(document.getElementById('venue'))
        document.getElementById('play').click()
        touch('down',1,1200,42,340)
        touch('up',1,1325,243,340)
        const pad = mid(document.getElementById('boost'))
        for (let n = 1; n <= 10; n++) {
          touch('down',1,1325+n*100,...pad)
          touch('up',1,1340+n*100,...pad)
        }
        window.ms = 2530
        step()
        touch('down',1,2645,...pad)
        touch('down',2,2645,...mid(document.getElementById('mark')))
        touch('up',2,2660,...mid(document.getElementById('mark')))
        touch('up',1,2680,...pad)
        const { counts, boosts, next } = inspect()
        for (const delay of [10,2000,3500,4500]) {
          window.ms = 1325+next*1000+delay
          step()
        }
        return { counts, boosts:boosts.length, room, hero }
      })
      assert.equal(state.counts.great, 1)
      assert.equal(state.counts.bad, 0)
      assert(state.boosts > 0)
      if (missing === 'all') assert(state.hero > 3000)
      if (missing !== 'portrait') assert(state.room > 3000)
      await page.waitForSelector('#result .share:enabled')
      assert(await page.isVisible('#portrait'))
      await page.locator('#result .share').click()
      assert.equal(await page.evaluate(() => sent.length), 1)
      assert(await page.isHidden('dialog'))
      await page.locator('#result .share').click()
      const name = await page.locator('dialog a[download]').getAttribute('download')
      assert.equal(name, await page.evaluate(() => sent[0].files[0].name))
      await page.locator('dialog p button').first().click()
      await page.waitForSelector('dialog', { state:'hidden' })
      assert.deepEqual(await page.evaluate(() => [sent.length, sent[1].text === undefined,
        sent[1].files[0] === sent[0].files[0], sent[1].files[0].size > 10000]), [2,true,true,true])
      await page.tap('#again')
      await page.waitForSelector('#standbyHome')
      assert(await page.isHidden('#error'))
      assert.deepEqual(errors, [])
      console.log(engine, missing, 'fallback drawing, simultaneous taps, sharing, retry PASS')
      await page.close()
    }
  } finally { await b.close() }
}
run()
