const assert = require('node:assert/strict')
const pw = require('playwright')
async function recovery(a, c, base) {
  await a.goto(base)
  await a.waitForSelector('#play:enabled')
  await a.evaluate(async () => {
    const menu = await import('./src/menu.js')
    const keys = ['head-spinner.bestTurns', 'head-spinner.bestPoints']
    const { getItem, setItem } = Storage.prototype
    window.attempts = []
    window.block = []
    window.deny = []
    Storage.prototype.getItem = function (k) {
      if (deny.includes(k)) throw new DOMException('blocked', 'SecurityError')
      return getItem.call(this, k)
    }
    Storage.prototype.setItem = function (k, v) {
      if (keys.includes(k)) attempts.push(+v)
      if (block.includes(k)) throw new DOMException('full', 'QuotaExceededError')
      setItem.call(this, k, v)
    }
    window.settle = async () => {
      for (const key of keys) if (navigator.locks) await navigator.locks.request(key, () => {})
    }
    window.playRound = async (spins, score) => {
      menu.reset()
      menu.started()
      menu.finished({ spins, score, reason: 'fall' })
      await settle()
    }
    window.state = () => ({
      disk: keys.map(k => +getItem.call(localStorage, k)),
      home: ['.bestTurns', 'strong'].map(s => +document.querySelector('#home ' + s).textContent),
      result: ['.bestTurns', 'strong'].map(s => +document.querySelector('#result ' + s).textContent),
      badges: [!turnRecord.hidden, !record.hidden],
      warning: !storageWarning.hidden,
    })
  })
  const check = async (disk, home, badges, warning) => {
    const actual = await a.evaluate(() => state())
    console.log(actual)
    assert.deepEqual(actual, { disk, home, result: home, badges, warning })
  }
  const both = [true, true], none = [false, false]
  await a.evaluate(() => playRound(6, 1200))
  await check([6, 1200], [6, 1200], both, false)
  await a.evaluate(() => {
    window.block = ['head-spinner.bestTurns', 'head-spinner.bestPoints']
    return playRound(12, 2600)
  })
  await check([6, 1200], [12, 2600], none, true)
  await a.evaluate(() => {
    window.block = []
    return playRound(10, 2200)
  })
  await check([12, 2600], [12, 2600], none, false)
  await a.evaluate(() => playRound(12, 2600))
  await check([12, 2600], [12, 2600], none, false)
  await a.evaluate(() => playRound(13, 2900))
  await check([13, 2900], [13, 2900], both, false)

  // Keep the two errors independent. A denied read must never authorize a write.
  await a.evaluate(() => {
    window.attempts = []
    window.deny = ['head-spinner.bestTurns']
    window.block = ['head-spinner.bestPoints']
    return playRound(14, 3000)
  })
  await check([13, 2900], [14, 3000], none, true)
  assert.deepEqual(await a.evaluate(() => attempts), [3000])
  await a.evaluate(() => {
    window.deny = []
    return playRound(15, 3000)
  })
  await check([15, 2900], [15, 3000], [true, false], true)
  await c.goto(base)
  await c.waitForSelector('#play:enabled')
  await c.evaluate(() => localStorage.setItem('head-spinner.bestPoints', '3100'))
  await a.waitForFunction(() => state().home[1] === 3100)
  await check([15, 3100], [15, 3100], [true, false], false)

  // The first confirmed timeout draw can precede presentation by several seconds.
  await a.evaluate(async () => {
    const m = await import('./src/menu.js')
    m.reset()
    m.started()
    window.block = []
    window.attempts = []
    document.querySelector('#result .share').disabled = false
    window.end = Object.freeze({ reason: 'time', spins: 16, score: 3200 })
    m.preserve(end)
    m.preserve(end)
    await settle()
  })
  assert.deepEqual(await a.evaluate(() => state().disk), [16, 3200])
  assert(await a.evaluate(() =>
    trivia.hidden && portrait.hidden && !trivia.textContent && record.hidden && turnRecord.hidden &&
    !document.querySelector('#result .share').disabled && document.querySelector('#result').hidden))
  await c.waitForFunction(() => document.querySelector('#home .bestTurns').textContent === '16')
  await a.evaluate(async () => {
    const m = await import('./src/menu.js')
    m.finished(end)
    await settle()
  })
  await check([16, 3200], [16, 3200], both, false)
  assert.deepEqual(await a.evaluate(() => attempts.slice().sort((a, b) => a - b)), [16, 3200])

  // A failed checkpoint must not write again or lose the successful badge at presentation.
  await a.evaluate(async () => {
    const m = await import('./src/menu.js')
    m.reset()
    m.started()
    window.attempts = []
    window.block = ['head-spinner.bestTurns']
    const next = Object.freeze({ reason: 'time', spins: 17, score: 3300 })
    m.preserve(next)
    await settle()
    window.block = []
    m.finished(next)
    m.finished(next)
    await settle()
    dispatchEvent(new Event('pageshow'))
  })
  await check([16, 3300], [17, 3300], [false, true], true)
  assert.deepEqual(await a.evaluate(() => attempts.slice().sort((a, b) => a - b)), [17, 3300])
  // A settings error and a best error must each be cleared by their own recovery.
  await a.evaluate(async () => {
    const { save } = await import('./src/services.js')
    window.block = ['head-spinner.volume']
    save('volume', 24)
    window.block = []
    await playRound(17, 3300)
  })
  await check([17, 3300], [17, 3300], none, true)
  await a.evaluate(async () => (await import('./src/services.js')).save('volume', 24))
  await check([17, 3300], [17, 3300], none, false)
  // A warning from countStart has no best key and must survive best recovery.
  await a.evaluate(() => {
    dispatchEvent(new Event('storageunavailable'))
    return playRound(18, 3400)
  })
  await check([18, 3400], [18, 3400], both, true)
  await a.evaluate(() => {
    localStorage.removeItem('head-spinner.bestPoints')
    localStorage.removeItem('head-spinner.bestTurns')
  })
}
async function test(engine) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const context = await b.newContext({ locale: 'ja', serviceWorkers: 'block' })
    // Storage races use menu.finished directly. Freeze only the unrelated
    // continuous home animation while the two real tabs exchange events.
    await context.route('**/src/app.js', async (route) => {
      const source = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body: source.replaceAll('requestAnimationFrame(frame)', ''),
      })
    })
    await context.route('**/*', route =>
      new URL(route.request().url()).origin === 'http://127.0.0.1:3000' ? route.fallback() : route.abort())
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
    await recovery(a, c, base)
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
    console.log(engine, b.version(), 'storage recovery, checkpoint, two tabs, denied access PASS')
  } finally {
    await b.close()
  }
}
test(process.argv[2])
