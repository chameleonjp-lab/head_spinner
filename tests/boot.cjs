const assert = require('node:assert/strict')
const pw = require('playwright')
const base = 'http://127.0.0.1:3000/'
async function localPage(b) {
  const p = await b.newPage({
    viewport: { width: 320, height: 568 },
    locale: 'ja',
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  })
  p.setDefaultTimeout(13000)
  await p.route('**/*', (r) => r.request().url().startsWith(base) ? r.continue() : r.abort())
  return p
}

// Keep the actual GL error sticky until the renderer reads it. Never manufacture
// getError() results, lose a context in a draw test, or touch the other canvas.
function instrument({ phase, target, failure }) {
  if (sessionStorage.tested) return
  sessionStorage.tested = '1'
  localStorage.setItem('head-spinner.mute', 'true')
  const realNow = performance.now.bind(performance)
  window.ms = 1000
  Object.defineProperty(performance, 'now', { value: () => ms })
  Element.prototype.setPointerCapture = () => {}
  const id = (canvas) => canvas.id || (canvas.matches('#studio > canvas') ? 'dancer' : 'other')
  const proto = WebGL2RenderingContext.prototype
  const read = proto.getError
  const trace = { reads: { venue: 0, dancer: 0 }, draws: 0, errors: [], losses: [], injected: null }
  window.trace = trace
  document.addEventListener('webglcontextlost', (e) => trace.losses.push(id(e.target)), true)
  proto.getError = function () {
    const code = read.call(this)
    const name = id(this.canvas)
    if (name in trace.reads) trace.reads[name]++
    if (code) trace.errors.push([name, code])
    return code
  }
  const method = target === 'venue' ? 'drawArrays' : 'drawElements'
  const draw = proto[method]
  window.inject = (canvas, method) => {
    const gl = canvas.getContext('webgl2')
    trace.injected = {
      canvas: id(canvas), method, atMs: ms, elapsedMs: Math.round(realNow()),
      state: document.querySelector('section:not([hidden])').id,
      spins: +document.getElementById('turns').textContent, lost: gl.isContextLost(),
    }
    if (method === 'webglcontextlost') canvas.dispatchEvent(new Event(method))
    else {
      window.pendingError = () => read.call(gl)
      gl.enable(-1) // one INVALID_ENUM, without throwing or cancelling later draws
    }
  }
  window.armed = phase === 'boot'
  proto[method] = function (...args) {
    if (id(this.canvas) !== target) return draw.apply(this, args)
    trace.draws++
    if (
      !armed ||
      failure !== 'draw' ||
      (phase === 'switch' && +document.getElementById('turns').textContent < 50)
    )
      return draw.apply(this, args)
    window.armed = false
    inject(this.canvas, method)
  }
  window.elapsed = realNow
}

// Drive the real swipe, landing, pause and score commit without racing a slow
// renderer between observing a hidden boost button and installing a fault.
function exercise({ phase, target, failure }) {
  const el = (id) => document.getElementById(id)
  function send(id, type, x, y) {
    const e = new PointerEvent('pointer' + type, {
      bubbles: true, pointerId: 1, isPrimary: true, clientX: x, clientY: y,
    })
    Object.defineProperty(e, 'timeStamp', { value: ms })
    el(id).dispatchEvent(e)
  }
  if (phase === 'boot') return
  el('play').click()
  send('arena', 'down', 55, 310)
  window.ms += 100
  send('arena', 'up', 250, 310)
  const start = ms
  function tick(t) {
    window.ms = start + t
    step()
  }
  function tap(id) {
    const r = el(id).getBoundingClientRect()
    for (const type of ['down', 'up']) send(id, type, r.left + r.width / 2, r.top + r.height / 2)
  }
  if (el('boost').hidden) throw Error('Swipe did not start a round')
  if (phase === 'timeout') {
    // Reach zero without extending, then fail the first confirmed time-up frame.
    for (let t = 400; t < 20000; t += 400) {
      tick(t)
      if (!el('mark').hidden) tap('mark')
    }
    tick(20000)
    window.armed = true
    tick(20460)
    return
  }
  if (phase === 'switch' || phase === 'load') {
    // The first venue is static. Arm only after launch, then really cross 50.
    window.armed = phase === 'switch'
    for (let t = 100; t <= 15000 && +el('turns').textContent < 50; t += 100) {
      tick(t)
      if (!el('error').hidden) break
      tap(el('mark').hidden ? 'boost' : 'mark')
    }
    if (phase === 'load') {
      const before = { ...trace.reads }
      const draws = trace.draws
      for (let i = 0; i < 24; i++) tick(ms - start + 16)
      trace.extraDraws = trace.draws - draws
      trace.extraReads = Object.keys(before).map((key) => trace.reads[key] - before[key])
    }
    return
  }
  if (phase === 'resume') {
    tick(500)
    if (target === 'dancer') {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    } else window.dispatchEvent(new Event('pagehide'))
    if (el('paused').hidden) throw Error('Did not pause')
    window.ms += 5000
    window.armed = true
    el('resume').click()
    return
  }
  tick(1250)
  if (el('mark').hidden) throw Error('Missing first target')
  tick(2800)
  if (!el('boost').hidden || !el('result').hidden) throw Error('Missing landing')
  if (failure === 'lost' || failure === 'pending') {
    const canvas = target === 'venue' ? el('venue') : document.querySelector('#studio > canvas:not([id])')
    inject(canvas, failure === 'lost' ? 'webglcontextlost' : 'enable')
  } else window.armed = true
  tick(4000)
  tick(5500)
}

async function graphicsCase(b, engine, phase, target, failure = 'draw') {
  const p = await localPage(b)
  const input = { phase, target, failure }
  const started = Date.now()
  try {
    await p.addInitScript(instrument, input)
    await p.route(base + 'src/app.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body: src.replaceAll('requestAnimationFrame(frame)', 'window.step = frame'),
      })
    }, { times: 1 })
    await p.goto(base)
    await p.waitForSelector('#play:enabled, #error:not([hidden])')
    await p.evaluate(exercise, input)
    // Wait for pending best writes, including Web Locks on supported engines.
    if (failure === 'none' && phase === 'landing')
      await p.waitForFunction(() => localStorage['head-spinner.bestPoints'] && localStorage['head-spinner.bestTurns'])
    const row = await p.evaluate(async () => {
      const $ = (s) => document.querySelector(s)
      const best = []
      for (const key of ['head-spinner.bestPoints', 'head-spinner.bestTurns']) {
        if (navigator.locks) await navigator.locks.request(key, () => {})
        best.push(localStorage.getItem(key))
      }
      return {
        ...trace,
        pending: window.pendingError?.(),
        state: $('#error').hidden ? $('section:not([hidden])').id : 'error',
        reason: $('#reason').textContent, disabled: $('#play').disabled,
        blocked: $('section:not([hidden])').inert, focused: document.activeElement === $('#error button'),
        result: !$('#result').hidden, spins: +$('#turns').textContent, timer: $('#timer').textContent,
        clockMs: ms, elapsedMs: Math.round(elapsed()), best,
      }
    })
    console.log(engine, JSON.stringify({ ...input, ...row, wallMs: Date.now() - started }))
    if (phase === 'switch' || phase === 'load') assert(row.spins >= 50 && row.spins < 100)
    if (phase === 'timeout') assert.equal(row.timer, '0.0')
    assert.deepEqual(row.losses, failure === 'lost' ? [target] : [])
    const invalid = failure === 'draw' || failure === 'pending'
    assert.deepEqual(row.errors, invalid ? [[target, 1280]] : [])
    if (failure === 'none') {
      assert.equal(row.injected, null)
      assert.equal(row.state, phase === 'landing' ? 'result' : 'game')
      if (phase === 'landing') assert(row.best.every((value) => +value > 0))
      if (phase === 'load') {
        assert(row.extraDraws > 0)
        assert.deepEqual(row.extraReads, [0, 0])
      }
      if (phase === 'resume') assert.equal(row.timer, '19.5')
      return
    }
    assert.equal(row.injected?.canvas, target)
    if (invalid) {
      assert.equal(row.injected.lost, false)
      assert.equal(row.pending, 0)
    }
    assert.equal(row.state, 'error')
    assert.match(row.reason, /3D/)
    assert(row.disabled && row.blocked && row.focused && !row.result)
    assert.deepEqual(row.best, [null, null])
    await p.tap('#error button')
    await p.waitForSelector('#play:enabled')
    assert.equal(await p.locator('#studio i').count(), 6)
  } finally {
    await p.close()
  }
}

async function graphics(b, engine) {
  const failures = []
  async function check(...args) {
    try {
      await graphicsCase(b, engine, ...args)
    } catch (error) {
      console.error(engine, ...args, error)
      failures.push(args.join(' '))
    }
  }
  for (const target of ['venue', 'dancer']) {
    await check('boot', target)
    await check('landing', target, 'lost')
    await check('landing', target)
    await check('resume', target)
  }
  await check('switch', 'venue')
  await check('landing', 'venue', 'pending')
  await check('timeout', 'venue')
  for (const phase of ['load', 'resume', 'landing'])
    await check(phase, 'venue', 'none')
  assert.deepEqual(failures, [])
  console.log(engine, 'graphics PASS')
}

async function run(engine) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    if (process.argv[3] === 'graphics') {
      if (process.argv[4]) return await graphicsCase(b, engine, ...process.argv.slice(4))
      return await graphics(b, engine)
    }
    const p = await localPage(b)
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
      if (mode === 'webgl') HTMLCanvasElement.prototype.getContext = () => null
    })
    await p.goto(base)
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
        base + 'src/' + path,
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
    ]) {
      if (mode === 'corrupt')
        await p.route(base + 'assets/head.bin', (route) => route.fulfill({ body: 'bad mesh' }), { times: 1 })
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
    await p.close()
    await graphics(b, engine)
    console.log(engine, 'boot PASS')
  } finally {
    await b.close()
  }
}
run(process.argv[2])
