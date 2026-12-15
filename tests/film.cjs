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
      document.addEventListener(
        type,
        (e) => Object.defineProperty(e, 'timeStamp', { value: ms }),
        true,
      )
    window.time = (t) =>
      new Promise((resolve) => {
        ms = t
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })
  })
  const before = process.argv[2] === 'before'
  const folder = before ? '.work/old' : '.work/clip'
  await p.route('**/src/game.js', async (route) => {
    const source = await (await route.fetch()).text()
    await route.fulfill({
      contentType: 'text/javascript',
      body: source.replace('function choice() {', "function choice() { return ['right','lower'];"),
    })
  })
  await p.goto('http://127.0.0.1:3000/' + (before ? '.work/base/' : ''))
  await p.waitForSelector('#play:enabled')
  fs.mkdirSync(folder, { recursive: true })
  for (let i = 0; i < 266; i++) {
    if (i === 24) await p.tap('#play')
    if (i === 48) {
      await p.mouse.move(80, 400)
      await p.mouse.down()
      await p.mouse.move(240, 400)
      await p.evaluate(() => time((1000 * 47) / 30 + 200))
      await p.mouse.up()
    }
    if (
      before &&
      ![12, 36, 87, 93, 102, 250].includes(i) &&
      ![23, 24, 47, 48, 63, 64, 88, 89, 94, 95, 115, 116, 148].includes(i)
    )
      continue
    if (i === 64 || i === 116) await p.tap('#boost')
    if (i === 89) await p.touchscreen.tap(201, 410)
    if (i === 95) await p.tap('#mark')

    await p.evaluate((t) => time(t), (i * 1000) / 30 + (i >= 48 ? 200 : 0))
    await p.screenshot({ type: 'jpeg', quality: 93, path: folder + '/' + i + '.jpg' })
  }
  await b.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
