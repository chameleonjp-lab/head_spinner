const { chromium } = require('playwright')
const fs = require('fs')
;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage({
    isMobile: true,
    hasTouch: true,
    locale: 'ja',
    viewport: { width: 402, height: 874 },
  })
  await p.addInitScript(() => {
    let ms = 0
    Object.defineProperty(performance, 'now', { value: () => ms })
    for (const type of ['pointerdown', 'pointerup', 'pointercancel'])
      document.addEventListener(type, (e) => Object.defineProperty(e, 'timeStamp', { value: ms }), true)
    window.time = (t) =>
      new Promise((resolve) => {
        ms = t
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })
  })
  await p.goto('http://127.0.0.1:3000')
  await p.waitForSelector('#play:enabled')
  fs.mkdirSync('.work/clip', { recursive: true })
  for (let i = 0; i < 232; i++) {
    if (i === 24) await p.tap('#play')
    if (i === 48) {
      await p.mouse.move(80, 400)
      await p.mouse.down()
      await p.mouse.move(240, 400)
      await p.evaluate(() => time((1000 * 47) / 30 + 200))
      await p.mouse.up()
    }
    if (i === 64 || i === 92) await p.tap('#boost')
    if (i === 95) await p.tap('#mark')
    if (i === 221) await p.tap('#again')
    await p.evaluate((t) => time(t), (i * 1000) / 30 + (i >= 48 ? 200 : 0))
    await p.screenshot({ type: 'jpeg', quality: 93, path: '.work/clip/' + i + '.jpg' })
  }
  await b.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
