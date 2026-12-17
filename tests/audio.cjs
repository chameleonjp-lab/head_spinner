// Real fetch, decoder and Web Audio graph. Observe only in this intercepted module.
const assert = require('node:assert/strict')
const pw = require('playwright')
async function run(engine) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await b.newPage()
    await p.route('**/*', (r) =>
      r.request().url().startsWith('http://127.0.0.1:3000/') ? r.continue() : r.abort(),
    )
    await p.route('**/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }))
    await p.route('**/audio.js', async (r) => {
      const src = await (await r.fetch()).text()
      await r.fulfill({
        contentType: 'text/javascript',
        body:
          src +
          `
      window.inspect=()=>({ctx,music,voice,calls,decodedTracks})
    `,
      })
    })
    await p.goto('http://127.0.0.1:3000/')
    await p.evaluate(async () => {
      window.a = await import('./src/audio.js')
      window.urls = []
      const request = window.fetch
      window.fetch = (url, opts) => {
        if (String(url).includes('/bgm/')) {
          urls.push(String(url).split('/').pop())
          if (window.fault) return fault(url, opts)
        }
        return request(url, opts)
      }
      const proto = AudioBufferSourceNode.prototype
      const start = proto.start,
        stop = proto.stop
      const active = new Set()
      window.peak = 0
      window.starts = []
      proto.start = function (...args) {
        const value = start.apply(this, args)
        if (this.loop) {
          active.add(this)
          window.peak = Math.max(peak, active.size)
          starts.push(args[1])
        }
        return value
      }
      proto.stop = function (...args) {
        active.delete(this)
        return stop.apply(this, args)
      }
      window.begin = (i) => {
        Math.random = () => i / 4
        a.prepareMusic()
      }
      document.querySelector('h1').onclick = () => begin(0)
    })
    await p.click('h1')
    const playing = () => p.waitForFunction(() => !!inspect().music?.node, null, { timeout: 9000 })
    for (let i = 0; i < 4; i++) {
      if (i) await p.evaluate((i) => begin(i), i)
      await p.waitForFunction(
        () =>
          !!inspect().music?.buffer && [...inspect().calls.values()].filter(Boolean).length === 3,
        null,
        { timeout: 9000 },
      )
      const data = await p.evaluate(async () => {
        const { music: m, ctx } = inspect()
        if (m.node) throw Error('early start')
        m.offset = m.buffer.duration - 0.12
        a.playMusic()
        const analyser = ctx.createAnalyser()
        m.node.connect(analyser)
        const delay = (ms) => new Promise((r) => setTimeout(r, ms))
        await delay(750)
        const wave = new Float32Array(analyser.fftSize)
        analyser.getFloatTimeDomainData(wave)
        const amplitude = Math.max(...wave)
        const loop = m.node.loop
        a.pauseMusic()
        const saved = m.offset
        if (m.node) throw Error('still playing')
        a.playMusic()
        if (starts.at(-1) !== saved) throw Error('offset')
        const old = m.node
        old.stop()
        for (let i = 0; i < 40 && m.node === old; i++) await delay(25)
        if (!m.node || m.node === old) throw Error('no onended recovery')
        for (const word of ['great', 'NICE', 'bad']) {
          a.sound(word)
          const source = inspect().voice
          a.sound('boost')
          if (!source || source !== inspect().voice) throw Error('cut off')
        }
        a.silence()
        a.stopMusic()
        return { file: urls.at(-1), duration: m.buffer.duration, loop, saved, amplitude, peak }
      })
      console.log(engine, data)
      assert(
        data.loop &&
          data.duration > 50 &&
          data.saved > 0 &&
          data.saved < 3 &&
          data.amplitude > 0 &&
          data.peak === 1,
      )
    }
    assert.deepEqual(await p.evaluate(() => urls), [
      'east-side.mp3',
      'west-side.mp3',
      'old-school-hip-hop.mp3',
      'block-party.mp3',
    ])
    await p.evaluate(() => {
      begin(0)
      a.playMusic()
      if (urls.length !== 4 || !inspect().music.node) throw Error('unnecessary decode on retry')
      a.stopMusic()
    })
    for (const mode of ['once', 'offline', 'corrupt', 'stall', 'all', 'gesture']) {
      await p.evaluate((mode) => {
        inspect().decodedTracks.clear()
        urls.length = 0
        window.fault = () => {
          if (mode === 'once' || (urls.length === 2 && !['all', 'gesture'].includes(mode)))
            window.fault = null
          if (mode === 'stall') return new Promise(() => {})
          if (mode === 'corrupt') return Promise.resolve(new Response('bad'))
          return Promise.reject(Error('offline'))
        }
        begin(0)
        a.playMusic()
      }, mode)
      if (mode === 'all' || mode === 'gesture') {
        await p.waitForFunction(() => !inspect().music.controller)
        assert.equal(await p.evaluate(() => urls.length), 8)
        await p.evaluate(() => (window.fault = null))
        if (mode === 'gesture') await p.click('body')
        else await p.evaluate(() => window.dispatchEvent(new Event('online')))
      }
      if (mode === 'stall') await p.waitForTimeout(4800)
      await playing()
      const log = await p.evaluate(() => urls)
      console.log(mode, log)
      if (mode === 'once') assert.deepEqual(log, ['east-side.mp3', 'east-side.mp3'])
      else if (!['all', 'gesture'].includes(mode))
        assert.deepEqual(log, ['east-side.mp3', 'east-side.mp3', 'west-side.mp3'])
    }
    await p.evaluate(async () => {
      const { ctx } = inspect()
      await ctx.suspend()
    })
    await p.click('body')
    await playing()
    // "interrupted" is specific to Safari. Simulate the state event and
    // restore the native getter before the recovery gesture.
    assert(
      await p.evaluate(() => {
        const { ctx, music } = inspect()
        Object.defineProperty(ctx, 'state', { value: 'interrupted', configurable: true })
        ctx.dispatchEvent(new Event('statechange'))
        delete ctx.state
        return !music.node
      }),
    )
    await p.click('body')
    await playing()
    await p.evaluate(async () => {
      await inspect().ctx.close()
    })
    await p.click('body')
    await playing()
    await p.evaluate(() => {
      const v = document.querySelector('#volume')
      window.setVolume = (x) => {
        v.value = x
        v.dispatchEvent(new Event('input'))
      }
      urls.length = 0
      setVolume(0)
      begin(0)
      a.playMusic()
      if (urls.length || inspect().music.node) throw Error('zero')
      mute.click()
      setVolume(24)
      begin(0)
      a.playMusic()
      if (urls.length || inspect().music.node) throw Error('muted')
      mute.click()
    })
    await playing()
    await p.evaluate(async () => {
      const { music } = inspect()
      await new Promise((resolve) => setTimeout(resolve, 120))
      const n = urls.length
      for (const toggle of [() => mute.click(), () => setVolume(+volume.value ? 0 : 24)]) {
        toggle()
        const saved = music.offset
        if (music.node || !saved) throw Error('muting lost playback position')
        toggle()
        if (!music.node || starts.at(-1) !== saved || urls.length !== n)
          throw Error('mute/zero resume')
      }
      a.stopMusic()
      inspect().decodedTracks.clear()
      for (const mode of ['home', 'mute', 'zero']) {
        let signal, deliver
        window.fault = (_, opts) => {
          signal = opts.signal
          return new Promise((resolve) => (deliver = resolve))
        }
        const n = urls.length
        begin(1)
        if (mode === 'home') a.stopMusic()
        else if (mode === 'mute') mute.click()
        else setVolume(0)
        if (!signal.aborted) throw Error('pending preparation not cancelled: ' + mode)
        deliver(new Response('late'))
        window.dispatchEvent(new Event('online'))
        a.playMusic()
        await new Promise((resolve) => setTimeout(resolve, 350))
        if (urls.length !== n + 1 || inspect().music?.node || inspect().decodedTracks.size)
          throw Error('cancelled session revived: ' + mode)
        a.stopMusic()
        if (mode === 'mute') mute.click()
        if (mode === 'zero') setVolume(24)
      }
    })
    console.log(engine, 'cancel preparation and mute/zero resume PASS')
    await p.evaluate(() => {
      inspect().decodedTracks.clear()
      window.fault = () => new Promise((resolve) => (window.deliver = resolve))
      begin(0)
      a.playMusic()
      window.fault = null
      begin(2)
      a.playMusic()
    })
    await playing()
    assert(
      await p.evaluate(async () => {
        const node = inspect().music.node
        deliver(await fetch('./assets/bgm/east-side.mp3'))
        await new Promise((r) => setTimeout(r, 200))
        return node === inspect().music.node && peak === 1
      }),
    )
    console.log(engine, 'recovery PASS')
  } finally {
    await b.close()
  }
}
run(process.argv[2])
