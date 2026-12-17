// Intercept the entire published tree. This test never contacts the live host.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const engine = process.argv[2]
const base = 'http://127.0.0.1:3000/head_spinner/'
const old = process.env.SPINNER_OLD
function previous(key) {
  if (old) return fs.readFileSync(path.join(old, key))
  if (key !== 'index.html') return 'export const oldBuild = true'
  return fs.readFileSync(key, 'utf8')
    .replace(' data-spinner-modules', '')
    .replace(/<script type="importmap">[^]*?<\/script>/, '')
    .replace('<div class="panel">', '<div class="panel"><input id="name"><button class="rank">old</button>')
}
async function run() {
  const b = await require('playwright')[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await b.newPage({ locale: 'ja', serviceWorkers: 'block' })
    let scenario
    const requests = []
    await p.route('**/*', route => {
      const url = new URL(route.request().url())
      if (!url.href.startsWith(base)) return route.abort()
      const key = url.pathname.slice('/head_spinner/'.length) || 'index.html'
      requests.push(key + url.search)
      if (scenario === 'offline' && key === 'src/services.js') return route.abort()
      const stale = key === scenario && (!url.search || key === 'index.html')
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
        '.json': 'application/json', '.woff2': 'font/woff2' }[path.extname(key)]
      return route.fulfill({ contentType: type || 'application/octet-stream',
        body: stale ? previous(key) : fs.readFileSync(key) })
    })
    await p.addInitScript(() => {
      if (!sessionStorage.seeded) {
        localStorage.setItem('head-spinner.name', 'untouched')
        localStorage.setItem('head-spinner.bestTurns', '37')
        sessionStorage.seeded = 'yes'
      }
    })
    const rows = []
    for (scenario of ['src/menu.js', 'src/services.js', 'index.html', 'offline', 'fresh']) {
      requests.length = 0
      await p.goto(base, { waitUntil: 'domcontentloaded' })
      await p.waitForSelector('#play:enabled, #error:not([hidden])')
      const row = { scenario, ready: await p.isEnabled('#play'),
        retired: await p.locator('#name:visible,.rank:visible').count(),
        requests: requests.filter(k => k.includes('.js?') || k.endsWith('.js')) }
      rows.push(row)
      console.log(engine, JSON.stringify(row))
      if (!row.ready) {
        scenario = 'recovered'
        await p.click('#error button')
        await p.waitForSelector('#play:enabled')
      }
      assert.equal(await p.locator('#home .bestTurns').textContent(), '37')
      assert.equal(await p.evaluate(() => localStorage.getItem('head-spinner.name')), 'untouched')
    }
    assert(rows.every(r => !r.retired))
    assert.deepEqual(rows.map(r => r.ready), [true, true, false, false, true])
    assert(rows.at(-1).requests.length > 2 && rows.at(-1).requests.every(k => k.includes('?v=')))
  } finally { await b.close() }
}
run()
