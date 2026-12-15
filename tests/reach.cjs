// Idealized fixed-frequency input through the real pointer handlers and HUD.
// Only the frame clock and pointer capture are simulated.
const assert = require('node:assert/strict')
const pw = require('playwright')
async function run(engine) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await b.newPage({
      viewport: { width: 402, height: 874 },
      locale: 'ja',
      isMobile: true,
      hasTouch: true,
    })
    await p.addInitScript(() => {
      window.ms = 1000
      Object.defineProperty(performance, 'now', { value: () => ms })
      Element.prototype.setPointerCapture = () => {}
      localStorage.setItem('head-spinner.mute', 'true')
    })
    await p.route('**/app.js', async (r) =>
      r.fulfill({
        contentType: 'text/javascript',
        body: (await (await r.fetch()).text()).replaceAll(
          'requestAnimationFrame(frame)',
          'window.step=frame',
        ),
      }),
    )
    await p.goto('http://127.0.0.1:3000/')
    await p.waitForSelector('#play:enabled')
    for (const hz of [10, 15]) {
      const row = await p.evaluate((hz) => {
        const el = (id) => document.getElementById(id)
        const send = (id, type, x, y) => {
          const e = new PointerEvent('pointer' + type, {
            bubbles: true,
            pointerId: 1,
            isPrimary: true,
            clientX: x,
            clientY: y,
          })
          Object.defineProperty(e, 'timeStamp', { value: ms })
          el(id).dispatchEvent(e)
        }
        el(hz === 10 ? 'play' : 'again').click()
        send('arena', 'down', 50, 350)
        window.ms += 50
        send('arena', 'up', 352, 350)
        const start = ms
        const notes = []
        let seen = 0
        for (let i = 1; i < 800 && !el('game').hidden; i++) {
          window.ms = start + (1000 * i) / hz
          step()
          if (el('boost').hidden) continue
          const id = el('mark').hidden ? 'boost' : 'mark'
          const r = el(id).getBoundingClientRect()
          if (!el('cheer').hidden && seen !== Math.floor(+el('turns').textContent / 30)) {
            seen = Math.floor(+el('turns').textContent / 30)
            notes.push([seen * 30, el('cheer').textContent])
          }
          for (const type of ['down', 'up'])
            send(id, type, r.left + r.width / 2, r.top + r.height / 2)
        }
        return {
          hz,
          spins: +el('resultSpins').textContent,
          score: document.querySelector('#result output').textContent,
          notes,
        }
      }, hz)
      console.log(engine, row)
      assert.equal(row.spins, hz === 10 ? 275 : 461)
      assert.equal(row.notes.length, Math.floor(row.spins / 30))
    }
  } finally {
    await b.close()
  }
}
run(process.argv[2] || 'chromium')
