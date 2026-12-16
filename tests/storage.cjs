const assert = require('node:assert/strict')
const pw = require('playwright')
async function test(engine) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const context = await b.newContext({ locale: 'ja' })
    // Storage races use menu.finished directly. Freeze only the unrelated
    // continuous home animation while the two real tabs exchange events.
    await context.route('**/src/app.js', async (route) => {
      const source = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body: source.replaceAll('requestAnimationFrame(frame)', ''),
      })
    })
    const base = 'http://127.0.0.1:3000/' + (process.argv[3] || '')
    const [a, c] = await Promise.all([context.newPage(), context.newPage()])
    await context.addInitScript(() => {
      window.writes = 0
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) {
        if (k === 'head-spinner.bestPoints') writes++
        set.call(this, k, v)
      }
    })
    const finish = (page, n) =>
      page.evaluate(async (score) => {
        const m = await import('./src/menu.js')
        m.reset()
        m.started()
        m.finished({ score, spins: 1 })
        if (navigator.locks) await navigator.locks.request('head-spinner.bestPoints', () => {})
      }, n)
    const check = async (page, expected) => {
      const value = await page.evaluate(() => [
        localStorage.getItem('head-spinner.bestPoints'),
        document.querySelector('#home strong').textContent,
        document.querySelector('#record').hidden,
        writes,
      ])
      console.log(value)
      assert.deepEqual(value.slice(0, 2), [String(expected), String(expected)])
      return value
    }
    for (const order of ['high', 'low', 'race']) {
      await Promise.all(
        [a, c].map(async (p) => {
          await p.goto(base)
          await p.waitForSelector('#play:enabled')
        }),
      )
      if (order === 'race') await Promise.all([finish(a, 20), finish(c, 7)])
      else if (order === 'high') {
        await finish(a, 20)
        await finish(c, 7)
      } else {
        await finish(c, 7)
        await finish(a, 20)
      }
      // WebKit can expose the new storage value before dispatching the
      // cross-tab event, especially during PNG encoding. Wait for the UI,
      // then still check storage, both scores, record flags and write counts.
      await c.waitForFunction(() => document.querySelector('#home strong').textContent === '20',
        null, { timeout: 4000 })
      const values = await check(c, 20)
      assert(values[2])
      assert.equal(await c.textContent('#result strong'), '20')
      if (order === 'high') assert.equal(values[3], 0)
      await finish(a, 20)
      assert.deepEqual((await check(a, 20)).slice(2), [true, 1])
      assert.equal(await a.textContent('#result strong'), '20')
      await c.reload()
      await c.waitForSelector('#play:enabled')
      await check(c, 20)
      await a.evaluate(() => localStorage.removeItem('head-spinner.bestPoints'))
    }
    // Scores and spins can have different winning rounds.
    await a.evaluate(async () => {
      const m = await import('./src/menu.js')
      for (const [score, spins] of [
        [30, 3],
        [29, 5],
      ]) {
        m.reset()
        m.started()
        m.finished({ score, spins })
        for (const key of ['bestPoints', 'bestTurns'])
          if (navigator.locks) await navigator.locks.request('head-spinner.' + key, () => {})
      }
    })
    assert.equal(await a.textContent('#result strong'), '30')
    assert.equal(await a.textContent('#result .bestTurns'), '5')
    assert(await a.evaluate(() => !turnRecord.hidden && document.querySelector('#record').hidden))
    for (const value of ['"abc"', '-1', '{}', '2.5', '[11]', 'false', '1e999', '{']) {
      await a.evaluate((v) => {
        localStorage.setItem('head-spinner.bestPoints', v)
        localStorage.setItem('head-spinner.name', '"Kai"')
      }, value)
      await a.reload()
      await a.waitForSelector('#play:enabled')
      await finish(a, 7)
      await check(a, 7)
      assert.equal(await a.locator('#name').count(), 0)
    }
    await a.evaluate(() => {
      for (const [k, v] of Object.entries({
        language: 'de',
        volume: 0,
        mute: true,
        name: 'Kai',
        bestPoints: 42,
      }))
        localStorage.setItem('head-spinner.' + k, JSON.stringify(v))
      localStorage.setItem('head-spinner.volume', '999')
    })
    await a.reload()
    await a.waitForSelector('#play:enabled')
    assert.equal(await a.inputValue('#language'), 'de')
    assert.equal(await a.inputValue('#volume'), '24')
    assert.equal(await a.getAttribute('#mute', 'aria-pressed'), 'true')
    assert.equal(await a.textContent('#home strong'), '42')
    await a.evaluate(() => {
      for (const [k, v] of Object.entries({
        language: 123,
        volume: 0,
        mute: 'false',
        name: {},
        bestPoints: 7,
      }))
        localStorage.setItem('head-spinner.' + k, JSON.stringify(v))
    })
    for (const mode of ['getItem', 'setItem']) {
      await a.reload()
      await a.waitForSelector('#play:enabled')
      assert.equal(await a.inputValue('#language'), 'ja')
      assert.equal(await a.locator('#name').count(), 0)
      assert.equal(await a.inputValue('#volume'), '0')
      assert.equal(await a.getAttribute('#mute', 'aria-pressed'), 'false')
      await a.evaluate((k) => {
        Storage.prototype[k] = () => {
          throw new DOMException(
            'blocked',
            k === 'getItem' ? 'SecurityError' : 'QuotaExceededError',
          )
        }
      }, mode)
      await finish(a, 22)
      assert.equal(await a.textContent('#home strong'), '22')
      assert(
        await a.evaluate(
          () =>
            !document.querySelector('#storageWarning').hidden &&
            document.querySelector('#record').hidden,
        ),
      )
    }
  } finally {
    await b.close()
  }
}
test(process.argv[2])
