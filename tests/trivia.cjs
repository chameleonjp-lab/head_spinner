// Serve the repository on port 3000. Test hooks stay in the intercepted module.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const pw = require('playwright')
const engine = process.argv[2]
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:3000/')
const proof = process.argv.includes('proof')
const out = '.work/trivia/' + engine
const ja = require('../src/trivia/ja.json')
const sizes = [
  [402, 874],
  [320, 568],
  [390, 844],
  [430, 932],
]

// Simulate requests that ignore abort(), both before and after headers.
async function recovery(p) {
  const en = require('../src/trivia/en.json')
  await p.evaluate((en) => {
    window.originalFetch = window.fetch
    window.requests = 0
    window.aborted = []
    window.fetch = (url, options) => {
      if (!String(url).endsWith('/en.json')) return originalFetch(url, options)
      const n = ++requests
      options?.signal?.addEventListener('abort', () => aborted.push(n))
      if (n === 1) return new Promise(resolve => {
        window.lateHeaders = () => resolve(Response.json({ 6: 'old headers' }))
      })
      if (n === 2) return Promise.resolve({
        ok: true,
        json: () => new Promise(resolve => {
          window.lateBody = () => resolve({ 6: 'old body', 5: 'wrong result' })
        }),
      })
      return Promise.resolve(Response.json({ ...en, 4: 'outside', 301: 'outside' }))
    }
    switchTo('en')
  }, en)
  const six = async () => {
    await p.evaluate(() => demo(6))
    await p.waitForSelector('#result .share:enabled')
    assert(await p.isVisible('#again'))
    assert(await p.isVisible('#back'))
    assert.equal(await p.textContent('#resultSpins'), '6')
  }
  for (const n of [1, 2]) {
    await six()
    assert(await p.isHidden('#trivia'))
    await p.waitForFunction(n => aborted.includes(n), n, { timeout: 6000 })
  }
  await six()
  await p.waitForFunction(line => trivia.textContent === line, en[6])
  await p.evaluate(() => {
    lateHeaders()
    lateBody()
  })
  assert.equal(await p.textContent('#trivia'), en[6])
  for (const n of [4, 5, 300, 301]) {
    await p.evaluate(n => demo(n), n)
    await p.waitForSelector('#result .share:enabled')
    assert.equal(await p.textContent('#trivia'), en[n] || '')
    assert.equal(await p.isHidden('#trivia'), !en[n])
  }
  assert.deepEqual(await p.evaluate(() => [requests, aborted]), [3, [1, 2]])
  // A late response from the same language before a switch must not replace
  // the current request. A new result may use only its own line.
  await p.evaluate(() => {
    window.german = 0
    window.fetch = (url, options) => {
      if (!String(url).endsWith('/de.json')) return originalFetch(url, options)
      if (++german === 1) return new Promise(resolve => {
        window.oldGerman = () => resolve(Response.json({ 6: 'stale', 5: 'stale' }))
      })
      return new Promise(resolve => {
        window.newGerman = () => resolve(Response.json({ 6: 'previous round', 5: 'current' }))
      })
    }
    switchTo('de')
    demo(6)
    switchTo('ja')
    switchTo('de')
    demo(6)
    demo(5)
    newGerman()
  })
  await p.waitForFunction(() => trivia.textContent === 'current')
  await p.evaluate(() => {
    oldGerman()
    window.fetch = originalFetch
  })
  await p.waitForSelector('#result .share:enabled')
  assert.equal(await p.textContent('#trivia'), 'current')
  assert.equal(await p.evaluate(() => german), 2)
  console.log('6 turns × 3, hanging headers/body, late responses, cache, 4/5/300/301, stale language/result PASS')
}

// Compare original text colors with every background pixel in each line's
// DOM Range (including the empty space between glyphs). No shadow credit.
async function contrast(p, label) {
  const ranges = await p.evaluate(() => {
    const walker = document.createTreeWalker(
      document.querySelector('#result'),
      NodeFilter.SHOW_TEXT,
    )
    const range = document.createRange(),
      ranges = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      if (!node.textContent.trim()) continue
      range.selectNodeContents(node)
      const style = getComputedStyle(node.parentElement)
      const large = parseFloat(style.fontSize) >= (Number(style.fontWeight) >= 700 ? 18.67 : 24)
      for (const rect of range.getClientRects()) {
        if (rect.width)
          ranges.push({
            ...rect.toJSON(),
            text: node.textContent,
            color: style.color,
            large,
          })
      }
    }
    return ranges
  })
  const sheet = await p.addStyleTag({ content: '#result * {color: transparent !important}' })
  const png = await p.screenshot({ fullPage: true })
  await sheet.evaluate((el) => el.remove())
  const worst = await p.evaluate(
    async ({ ranges, src }) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext('2d')
      g.drawImage(img, 0, 0)
      const pixels = g.getImageData(0, 0, img.width, img.height).data
      const luminance = (rgb) =>
        rgb.reduce((sum, c, i) => {
          const v = c / 255
          return (
            sum +
            [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
          )
        }, 0)
      const worst = {}
      for (const { text, color, large, left, right, top, bottom } of ranges) {
        const fg = luminance(color.match(/\d+/g).map(Number))
        const key = large ? 'large' : 'normal'
        for (let y = Math.max(0, Math.floor(top)); y < Math.min(bottom, img.height); y++) {
          for (let x = Math.max(0, Math.floor(left)); x < Math.min(right, img.width); x++) {
            const offset = (y * img.width + x) * 4
            const rgb = Array.from(pixels.subarray(offset, offset + 3))
            const bg = luminance(rgb)
            const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
            if (!worst[key] || ratio < worst[key].ratio)
              worst[key] = { ratio, text, color, rgb, x, y }
          }
        }
      }
      return worst
    },
    { ranges, src: 'data:image/png;base64,' + png.toString('base64') },
  )
  return { label, ...worst }
}

async function run() {
  const browser = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await browser.newPage({
      locale: 'ja',
      serviceWorkers: 'block',
      isMobile: true,
      hasTouch: true,
      viewport: { width: 402, height: 874 },
    })
    p.setDefaultTimeout(10000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const loads = []
    p.on('request', (r) => {
      if (r.url().includes('/trivia/')) loads.push(r.url().split('/').pop())
    })
    await p.addInitScript(() => {
      window.urls = new Set()
      const create = URL.createObjectURL,
        revoke = URL.revokeObjectURL
      URL.createObjectURL = (blob) => {
        const url = create(blob)
        if (blob.type === 'image/png') urls.add(url)
        return url
      }
      URL.revokeObjectURL = (url) => {
        urls.delete(url)
        revoke(url)
      }
      window.glCanvases = new Set()
      const context = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === 'webgl2') glCanvases.add(this)
        return context.call(this, type, ...args)
      }
      Object.defineProperty(navigator, 'canShare', { value: () => true })
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: (data) => (window.shared = data),
      })
    })
    await p.route('**/starts.js', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: 'window.starts = 0; export function countStart() { window.starts++ }',
      }),
    )
    // Keep the production frame loop. Removing it changes when Chromium
    // schedules asynchronous canvas encoding on the otherwise static result.
    await p.route('**/app.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body:
          src +
          `
          window.demo = (spins, score=spins*190) => {
            reset()
            started()
            round={end:{spins,score}}
            result()
          }
          window.switchTo = key => {
            language.value = key
            language.dispatchEvent(new Event('change'))
          }`,
      })
    })
    await p.route('**/*', route =>
      new URL(route.request().url()).origin === base.origin ? route.fallback() : route.abort())
    // The stage and venue precede the existing shared WebGL portrait.
    await p.goto(base.href)
    await p.waitForSelector('#play:enabled')
    await p.evaluate(() => document.fonts.ready)
    assert.deepEqual(loads, ['ja.json'])
    assert.equal(await p.evaluate(() => glCanvases.size), 2)
    if (process.argv.includes('recovery')) {
      await recovery(p)
      assert.deepEqual(errors, [])
      return
    }
    fs.mkdirSync(out, { recursive: true })
    const ready = () => p.waitForSelector('#result .share:enabled')
    const demo = async (n) => {
      await p.evaluate((n) => demo(n), n)
      await ready()
      assert.equal(await p.textContent('#trivia'), ja[n] || '')
      assert.equal(await p.isHidden('#trivia'), !ja[n])
      assert(await p.isVisible('#portrait'))
      assert(
        await p.evaluate(() => document.activeElement === document.querySelector('#result h2')),
      )
    }
    const ratios = []
    await p.setViewportSize({ width: 320, height: 568 })
    await demo(24)
    await p.waitForSelector('#turnRecord:visible')
    await p.waitForSelector('#record:visible')
    if (proof) await p.screenshot({ path: out + '/records.png' })
    await p.setViewportSize({ width: 402, height: 874 })
    for (const [n, pose] of [
      [0, 1],
      [4, 1],
      [5, 1],
      [19, 1], [20, 2], [24, 2], [99, 9], [100, 10], [299, 25],
      [124, 12],
      [125, 12],
      [249, 24],
      [250, 25],
      [300, 25],
      [301, 25],
      [400, 25],
    ]) {
      await demo(n)
      assert.equal(await p.getAttribute('#portrait', 'data-pose'), String(pose))
    }
    assert(
      await p.evaluate(() => {
        const row = document.querySelector('.finalTurns')
        const score = row.nextElementSibling
        return (
          row.children.length === 2 &&
          score.querySelector('output') &&
          score.nextElementSibling === trivia &&
          trivia.nextElementSibling.matches('.records') &&
          portrait.getAttribute('aria-hidden') === 'true' &&
          getComputedStyle(portrait).pointerEvents === 'none'
        )
      }),
    )
    const shot = async (n) => {
      await demo(n)
      await p.screenshot({ path: out + '/' + n + '.png' })
      ratios.push(await contrast(p, n))
      await p.tap('#result .share')
      assert(
        await p.evaluate(
          () =>
            shared.text.includes('https://chameleonjp.com/head_spinner/') &&
            (!trivia.textContent || !shared.text.includes(trivia.textContent)),
        ),
      )
      const png = await p.evaluate(async () => {
        const file = shared.files[0]
        const reader = new FileReader()
        return new Promise((resolve) => {
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.readAsDataURL(file)
        })
      })
      const data = Buffer.from(png, 'base64')
      assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [1200, 630])
      fs.writeFileSync(out + '/' + n + '-card.png', data)
    }
    if (proof) {
      for (const n of [
        10, 24, 30, 40, 50, 60, 70, 80, 90, 100, 110, 124, 125, 130, 140, 150, 160, 170, 180, 190,
        200, 210, 220, 230, 249, 250, 300, 301,
      ])
        await shot(n)
    }
    if (proof) {
      for (const [width, height] of sizes.slice(1)) {
        await p.setViewportSize({ width, height })
        for (const n of [24, 124, 300, 301]) {
          await demo(n)
          ratios.push(await contrast(p, width + '-' + n))
          await p.screenshot({ path: out + '/' + width + '-' + n + '.png' })
        }
      }
    }
    await demo(124)
    // Measure proportional glyphs using the browser's selected fonts.
    const languages = await p.evaluate(() => Array.from(language.options, (o) => o.value))
    const matrix = []
    for (const lang of languages) {
      const data = require('../src/trivia/' + lang + '.json')
      const n = await p.evaluate(
        async ({ lang, data }) => {
          switchTo(lang)
          await document.fonts.ready
          const g = document.createElement('canvas').getContext('2d')
          const style = getComputedStyle(trivia)
          g.font = style.fontSize + ' ' + style.fontFamily
          const width = (k) => g.measureText(data[k]).width
          return Number(Object.keys(data).sort((a, b) => width(b) - width(a))[0])
        },
        { lang, data },
      )
      await p.evaluate((n) => demo(n, 123456), n)
      await ready()
      await p.waitForFunction((line) => trivia.textContent === line, data[n])
      // Stress both badges, even for a score lower than the preceding fixture.
      await p.evaluate(() => {
        record.hidden = turnRecord.hidden = false
      })
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        await p.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        )
        const metrics = await p.evaluate(() => {
          const box = (el) => el.getBoundingClientRect()
          const a = box(resultSpins),
            b = box(document.querySelector('.finalTurns span'))
          const buttons = [...document.querySelectorAll('#result button')].filter(
            (el) => !el.hidden,
          )
          return {
            row: a.left >= 0 && a.right < b.left && b.right <= innerWidth && b.top < a.bottom,
            lines: Math.round(box(trivia).height / parseFloat(getComputedStyle(trivia).lineHeight)),
            fits: trivia.scrollWidth <= trivia.clientWidth && box(portrait).width > 0,
            reachable: buttons.every((el) => {
              const { x, y, width, height } = box(el)
              return (
                width >= 44 &&
                height >= 44 &&
                document.elementFromPoint(x + width / 2, y + height / 2) === el
              )
            }),
            bottom: box(back).bottom,
          }
        })
        matrix.push({ width, lang, n, ...metrics })
        assert(metrics.bottom <= height + 1, JSON.stringify({ width, lang, n, ...metrics }))
        if (proof) ratios.push(await contrast(p, lang + '-' + width + '-' + n))
        if (proof && (lang === 'ja' || width === 320))
          await p.screenshot({ path: out + '/' + lang + '-' + width + '.png', fullPage: true })
      }
    }
    fs.writeFileSync(out + '/matrix.json', JSON.stringify(matrix, null, 2))
    assert.deepEqual(
      matrix.filter((m) => !m.row || !m.fits || !m.reachable),
      [],
    )
    if (proof) {
      fs.writeFileSync(out + '/contrast.json', JSON.stringify(ratios, null, 2))
      assert.deepEqual(
        ratios.filter((r) => r.normal.ratio < 4.5 || r.large.ratio < 3),
        [],
      )
    }

    // One in-flight encoder. Complete it after navigation or a newer result.
    await p.setViewportSize({ width: 320, height: 568 })
    await p.evaluate(() => switchTo('ja'))
    await ready()
    await p.evaluate(() => {
      const encode = HTMLCanvasElement.prototype.toBlob
      HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
        if (window.hold) {
          window.hold = false
          window.release = () => {
            window.release = null
            callback(new Blob(['stale']))
          }
        } else encode.call(this, callback, ...args)
      }
    })
    const hold = async () => {
      await p.evaluate(() => {
        window.hold = true
        demo(124, 111)
      })
      await p.waitForFunction(() => !!window.release)
    }
    for (const target of ['#again', '#back']) {
      await hold()
      await p.tap(target)
      await p.evaluate(() => release())
      assert(await p.isVisible(target === '#again' ? '#game' : '#home'))
      assert(
        await p.evaluate(
          () =>
            !trivia.textContent &&
            trivia.hidden &&
            portrait.hidden &&
            !portrait.width &&
            !urls.size,
        ),
      )
    }
    await hold()
    const starts = await p.evaluate(() => window.starts)
    await p.evaluate(() => switchTo('en'))
    await ready()
    await p.waitForFunction(
      (line) => trivia.textContent === line,
      require('../src/trivia/en.json')[124],
    )
    await p.evaluate(() => release())
    await p.locator('#result .share').evaluate(el => el.click())
    assert.equal(await p.evaluate(() => window.starts), starts)
    assert(
      await p.evaluate(() => shared.files[0].size > 10000 && shared.text.includes('124 spins')),
    )
    await hold()
    await p.evaluate(() => { window.shared = null; demo(250, 222) })
    await ready()
    await p.evaluate(() => release())
    await p.locator('#result .share').evaluate(el => el.click())
    assert.equal(await p.evaluate(() => urls.size), 1)

    await p.waitForFunction(() => !!window.shared)
    assert.equal(await p.evaluate(() => shared.files[0].name), 'head-spinner-222.png')
    assert.equal(await p.evaluate(() => urls.size), 1)
    await p.evaluate(() => {
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: () => {
          window.cancelled = true
          throw new DOMException('Cancelled', 'AbortError')
        },
      })
    })
    await p.locator('#result .share').evaluate(el => el.click())
    assert(await p.evaluate(() => window.cancelled))
    assert(await p.isHidden('dialog'))

    // A stale language response must not reappear, even on a later play.
    await p.evaluate(() => {
      const request = window.fetch
      window.fetch = (url, ...args) => {
        if (String(url).endsWith('/fr.json'))
          return new Promise((r) => {
            window.finishFrench = () => r(Response.json({ 24: 'stale' }))
          })
        if (String(url).endsWith('/es.json')) return Promise.reject(Error('offline'))
        return request(url, ...args)
      }
      switchTo('fr')
      demo(24)
    })
    await ready()
    assert(await p.isHidden('#trivia'))
    await p.evaluate(() => switchTo('ja'))
    await ready()
    await p.waitForFunction((line) => trivia.textContent === line, ja[24])
    await p.evaluate(() => finishFrench())
    assert.equal(await p.textContent('#trivia'), ja[24])
    await p.evaluate(() => switchTo('es'))
    await ready()
    assert(await p.isHidden('#trivia'))
    assert(await p.isVisible('#portrait'))
    await p.click('#again')
    assert(await p.isVisible('#game'))
    await p.evaluate(() => {
      switchTo('ja')
      portrait.getContext = () => null
      Object.defineProperty(navigator, "share", {configurable:true, value:undefined})
      demo(24)
    })
    await ready()
    assert(await p.isHidden('#portrait'))
    await p.locator('#result .share').evaluate(el => el.click())
    await p.waitForSelector('dialog img')
    await p.evaluate(() => document.querySelector('dialog img').decode())
    assert(await p.evaluate(() => document.querySelector('dialog img').naturalWidth === 1200))
    assert(!(await p.inputValue('dialog textarea')).includes(ja[24]))
    await p.tap('dialog > button')

    // Text zoom, a change of aspect ratio, and CSS zoom on the whole result.
    await p.evaluate(() => {
      delete portrait.getContext
      demo(300, 987654)
    })
    await ready()
    await p.setViewportSize({ width: 568, height: 320 })
    await p.setViewportSize({ width: 320, height: 568 })
    for (const css of [':root{font-size:200%}', '#result{zoom:1.25}']) {
      const sheet = await p.addStyleTag({ content: css })
      await p.evaluate(() => dispatchEvent(new Event('resize')))
      await p.evaluate(() => window.scrollTo(0, 0))
      assert(
        await p.evaluate(
          () => document.querySelector('.resultArt').getBoundingClientRect().top >= 0,
        ),
      )
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await p.waitForFunction(() => back.getBoundingClientRect().bottom <= innerHeight + 1)
      if (proof)
        await p.screenshot({
          path: out + (css.startsWith(':') ? '/text.png' : '/zoom.png'),
          fullPage: true,
        })
      assert(
        await p.evaluate(() => {
          const a = resultSpins.getBoundingClientRect()
          const b = document.querySelector('.finalTurns span').getBoundingClientRect()
          const r = back.getBoundingClientRect()
          return (
            a.left >= 0 &&
            a.right < b.left &&
            b.right <= innerWidth &&
            r.bottom <= innerHeight + 1 &&
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === back &&
            trivia.scrollWidth <= trivia.clientWidth
          )
        }),
        css,
      )
      await sheet.evaluate((el) => el.remove())
    }
    await p.tap('#back')
    assert(await p.isVisible('#home'))
    assert.deepEqual(
      await p.evaluate(() => [
        urls.size,
        glCanvases.size,
        document.querySelectorAll('canvas').length,
      ]),
      [0, 3, 5],
    )
    await recovery(p)
    assert.deepEqual(errors, [])
    console.log(
      engine,
      browser.version(),
      'result layouts',
      matrix.length,
      'contrast',
      ratios.length,
    )
  } finally {
    await browser.close()
  }
}
run()
