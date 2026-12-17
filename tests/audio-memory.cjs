// Keep the game rendering its swipe prompt while exercising real BGM sessions.
const assert = require('node:assert/strict')
const pw = require('playwright')
const base = 'http://127.0.0.1:3000/'
const tracks = ['east-side', 'west-side', 'old-school-hip-hop', 'block-party']
const budget = 64 * 1024 ** 2

// Force the native-rate fallback in a fresh document. The newest song must
// stay playable even when the four native buffers cannot fit together.
async function fallback(page) {
  await page.route(base, (r) => r.fulfill({
    contentType: 'text/html',
    body: '<button id="play">Play</button><button id="mute"></button><input id="volume">',
  }))
  await page.addInitScript(() => {
    window.OfflineAudioContext = undefined
  })
  await page.reload()
  await page.evaluate(async () => {
    window.audio = await import('./src/audio.js')
    window.begin = (i) => {
      Math.random = () => i / 4
      audio.prepareMusic()
      audio.playMusic()
    }
    document.querySelector('#play').onclick = () => begin(0)
  })
  await page.click('#play')
  for (const [i, track] of tracks.entries()) {
    if (i) await page.evaluate((i) => begin(i), i)
    await page.waitForFunction(() => !!inspect().music?.node, null, { timeout: 9000 })
    const bytes = await page.evaluate(({ i, track }) => {
      const { ctx, decodedTracks, music } = inspect()
      const b = decodedTracks.get(track)
      if (b !== music.node.buffer || b.sampleRate !== ctx.sampleRate) throw Error('native fallback')
      begin(i)
      if (inspect().music.node?.buffer !== b) throw Error('evicted newest song')
      return [...decodedTracks.values()].reduce((n, b) => n + b.length * b.numberOfChannels * 4, 0)
    }, { i, track })
    console.log('native fallback', track, bytes)
    assert(bytes <= budget)
  }
}

async function run(engine) {
  const browser = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const page = await browser.newPage({
      viewport: { width: 402, height: 874 },
      isMobile: true,
      hasTouch: true,
    })
    const requests = [], errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', async (route) => {
      const url = route.request().url()
      if (!url.startsWith(base)) return route.abort()
      if (url.endsWith('/starts.js'))
        return route.fulfill({ contentType: 'text/javascript', body: 'export function countStart() {}' })
      if (url.endsWith('/audio.js')) {
        const src = await (await route.fetch()).text()
        return route.fulfill({
          contentType: 'text/javascript',
          body: src + '\nwindow.inspect=()=>({ctx,music,decodedTracks})',
        })
      }
      if (url.includes('/bgm/')) requests.push(url.split('/').pop())
      return route.continue()
    })
    await page.goto(base)
    await page.waitForSelector('#play:enabled')
    await page.click('h1') // Unlock the live context with a real gesture.
    const data = await page.evaluate(async (names) => {
      const audio = await import('./src/audio.js')
      const active = new Set(), rows = [], frames = [[], []]
      let peak = 0, started, decodes = 0
      const source = AudioBufferSourceNode.prototype
      const { start, stop } = source
      source.start = function (...args) {
        const result = start.apply(this, args)
        if (this.loop) {
          started = performance.now()
          active.add(this)
          peak = Math.max(peak, active.size)
        }
        return result
      }
      source.stop = function (...args) {
        active.delete(this)
        return stop.apply(this, args)
      }
      const proto = BaseAudioContext.prototype
      const decode = proto.decodeAudioData
      proto.decodeAudioData = async function (...args) {
        const buffer = await decode.apply(this, args)
        if (buffer.duration > 50) decodes++
        return buffer
      }
      const random = Math.random
      const frame = () => new Promise(requestAnimationFrame)
      let last = await frame()
      for (let i = 0; i < 16; i++) {
        const index = i % names.length, track = names[index]
        Math.random = () => index / names.length
        const prep = performance.now()
        if (!i) document.querySelector('#play').click()
        else audio.prepareMusic()
        Math.random = random
        if (active.size) throw Error('started before play')
        const play = performance.now()
        audio.playMusic()
        const sync = active.size === 1
        for (let j = 0; j < 8 || !active.size; j++) {
          const t = await frame()
          frames[Number(i >= names.length)].push(t - last)
          last = t
          if (!active.size && performance.now() - play > 9000) throw Error('no music: ' + track)
        }
        const { music, decodedTracks } = inspect()
        const b = music.node.buffer
        if (b !== decodedTracks.get(track) || b !== music.buffer) throw Error('wrong track: ' + track)
        const expected = [58.80, 67.44, 61.04, 73.92][index]
        if (b.numberOfChannels !== 2 || Math.abs(b.duration - expected) > 0.1)
          throw Error('incomplete stereo track')
        const bytes = [...decodedTracks.values()].reduce(
          (sum, entry) => sum + entry.length * entry.numberOfChannels * 4, 0,
        )
        rows.push({
          i, track, hz: b.sampleRate, seconds: +b.duration.toFixed(2), bytes, decodes, sync,
          prepMs: +(started - prep).toFixed(1), playMs: +(started - play).toFixed(1),
        })
        audio.stopMusic()
        if (active.size || inspect().music) throw Error('still playing after stop')
      }
      function stats(ms) {
        ms.sort((a, b) => a - b)
        const percentile = (p) => +ms[Math.ceil(ms.length * p) - 1].toFixed(1)
        return { count: ms.length, p50: percentile(0.5), p95: percentile(0.95), max: percentile(1) }
      }
      return {
        outputHz: inspect().ctx.sampleRate, rows, peak, decodes,
        coldFrameMs: stats(frames[0]), retryFrameMs: stats(frames[1]),
      }
    }, tracks)
    console.log(engine, browser.version(), JSON.stringify({ requests, ...data }, null, 2))
    assert.deepEqual(requests, tracks.map((t) => t + '.mp3'))
    assert.equal(data.peak, 1)
    assert.equal(data.decodes, 4)
    assert(data.rows.slice(4).every((r) => r.sync), 'retry must start synchronously')
    const bytes = Math.max(...data.rows.map((r) => r.bytes))
    assert(bytes <= budget, 'retained BGM exceeds 64 MiB: ' + bytes)
    requests.length = 0
    await fallback(page)
    assert.deepEqual(requests, tracks.map((t) => t + '.mp3'))
    assert.deepEqual(errors, [])
    console.log(engine, 'audio memory PASS')
  } finally {
    await browser.close()
  }
}
run(process.argv[2])
