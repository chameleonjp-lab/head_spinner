// Loopback module contract, including the old single-record-only receiver.
const assert = require('node:assert/strict')
const pw = require('playwright')
const engine = process.argv[2]
const origin = 'http://127.0.0.1:3000'

async function run() {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await b.newPage({ viewport: { width: 402, height: 874 } })
    const external = []
    let supported = false
    await p.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) {
        external.push(url.hostname)
        return route.abort()
      }
      const js = (body) => route.fulfill({ contentType: 'text/javascript', body })
      if (url.pathname === '/chameleonjp_lab/play-start.js')
        return js(`
          export function recordPlayStart() {window.single++}
          recordPlayStart.batchOnlyProtocol=${supported ? 1 : 0}
          recordPlayStart.durable=async (slug,opts)=>{window.receipts.push({slug,...opts});return true}
        `)
      if (url.pathname === '/src/starts.js')
        return js((await (await route.fetch()).text()).replace('https://chameleonjp.com', origin))
      if (url.pathname === '/src/app.js')
        return js(
          (await (await route.fetch()).text()).replaceAll(
            'requestAnimationFrame(frame)',
            'window.step=frame',
          ),
        )
      return route.continue()
    })
    await p.addInitScript(() => {
      window.receipts = []
      window.single = 0
      window.ms = 1000
      Object.defineProperty(performance, 'now', { value: () => ms })
      Element.prototype.setPointerCapture = () => {}
      window.fire = (target, type, x) => {
        const e = new PointerEvent(type, {
          clientX: x,
          clientY: 340,
          pointerId: 1,
          isPrimary: true,
          bubbles: true,
        })
        Object.defineProperty(e, 'timeStamp', { value: ms })
        target.dispatchEvent(e)
      }
      window.swipe = (dx) => {
        fire(arena, 'pointerdown', 201)
        ms += 120
        fire(arena, 'pointerup', 201 + dx)
      }
      window.pending = () =>
        Object.keys(localStorage).filter((k) => k.startsWith('head-spinner.pending.'))
    })
    await p.goto(origin)
    await p.waitForSelector('#play:enabled')
    const row = await p.evaluate(() => {
      play.click()
      swipe(10)
      if (pending().length) throw Error('invalid swipe counted')
      swipe(-151)
      const [key] = pending()
      return { id: key.split('.').at(-1), startedAt: Number(localStorage.getItem(key)) }
    })
    assert.equal(await p.evaluate(() => single), 0)
    supported = true
    await p.reload()
    await p.waitForSelector('#play:enabled')
    await p.waitForFunction(() => receipts.length === 1)
    assert.deepEqual(await p.evaluate(() => receipts[0]), {
      ...row,
      slug: 'head_spinner',
      requireBatch: true,
    })
    await p.evaluate(() => {
      const input = document.querySelector('#name')
      input.value = 'Local'
      input.dispatchEvent(new Event('input'))
      play.click()
      swipe(152)
      fire(boost, 'pointerdown', 180)
      fire(boost, 'pointerup', 180)
      ms += 1210
      step()
      ms += 1800
      step()
      ms += 1200
      step()
      if (document.querySelector('#result').hidden) throw Error('missing result')
      again.click()
      again.click()
      swipe(5)
    })
    await p.waitForFunction(() => receipts.length === 2)
    await p.evaluate(() => swipe(-153))
    await p.waitForFunction(() => receipts.length === 3)
    const data = await p.evaluate(() => receipts)
    assert.equal(new Set(data.map((x) => x.id)).size, 3)
    assert(
      data.every((r) => r.requireBatch && Object.keys(r).length === 4 && r.slug === 'head_spinner'),
    )
    assert.equal(await p.evaluate(() => single), 0)
    assert.deepEqual(external, [])
    console.log(engine, 'no legacy calls, three valid swipes, no name/score PASS')
  } finally {
    await b.close()
  }
}
run()
