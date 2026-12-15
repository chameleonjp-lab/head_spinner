// Time-stamped pointer events on a real 400 CSS pixel arena. The intercepted
// app exposes only the initial state and a way to return to the ready pose.
const pw = require('playwright')
const assert = require('node:assert/strict')
async function run(engine) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await b.newPage({
      viewport: { width: 400, height: 800 },
      isMobile: true,
      hasTouch: true,
    })
    await p.addInitScript(() => {
      localStorage.setItem('head-spinner.mute', 'true')
      Element.prototype.setPointerCapture = () => {}
      window.ms = 0
      Object.defineProperty(performance, 'now', { value: () => ms })
    })
    await p.route('**/app.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body:
          src.replaceAll('requestAnimationFrame(frame)', '') +
          '\nwindow.launchState=()=>[accepted?.direction,accepted?.speed]',
      })
    })
    await p.goto('http://127.0.0.1:3000/')
    await p.waitForSelector('#play:enabled')
    const rows = await p.evaluate(() => {
      const fire = (type, x, y, id = 1) => {
        const e = new PointerEvent(type, {
          clientX: x,
          clientY: y,
          pointerId: id,
          isPrimary: id === 1,
          bubbles: true,
        })
        Object.defineProperty(e, 'timeStamp', { value: ms })
        arena.dispatchEvent(e)
      }
      play.click()
      fire('pointerdown', 100, 350)
      fire('pointerdown', 300, 350, 2)
      window.ms += 90
      fire('pointerup', 100, 350, 2)
      fire('lostpointercapture', 300, 350)
      fire('pointerup', 300, 350)
      if (launchState()[0]) throw Error('lost contact')
      const rows = []
      for (const dir of [-1, 1])
        for (const duration of [550, 200, 100, 70, 50]) {
          again.click()
          fire('pointerdown', 200 - 94 * dir, 350)
          window.ms += duration
          fire('pointerup', 200 + 94 * dir, 350)
          rows.push([dir, duration, ...launchState()])
        }
      return rows
    })
    console.log(engine, rows)
    rows.forEach(([dir, ms, actual, speed], i) => {
      assert.equal(dir, actual)
      assert(Math.abs(speed - [1.14181818, 1.74, 2.89, 4.3, 6.18][i % 5]) < 1e-7, String(ms))
    })
  } finally {
    await b.close()
  }
}
run(process.argv[2])
