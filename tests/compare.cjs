// Serve the repository on loopback with a git archive of 5a98b18 in .work/base.
const { chromium } = require('playwright')
const fs = require('node:fs')
async function compare() {
  const b = await chromium.launch()
  try {
    const page = await b.newPage()
    await page.route('**/app.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
    await page.route('**/stage.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body: src.replace(
          'if (!initialized)',
          `
        if(window.side)for(let i=0;i<vertices.length;i+=9)for(const j of [i,i+3]){
          const x=vertices[j]; vertices[j]=-vertices[j+2];vertices[j+2]=x
        }
        if (!initialized)`,
        ),
      })
    })
    await page.goto('http://127.0.0.1:3000/')
    await page.evaluate(async () => {
      const output = document.createElement('canvas')
      output.width = 800
      output.height = 820
      const ctx = output.getContext('2d')
      const models = []
      for (const path of ['./.work/base/', './']) {
        const { stage } = await import(path + 'src/stage.js')
        const { Round } = await import(path + 'src/game.js')
        const c = document.createElement('canvas')
        c.style = 'width:400px;height:400px'
        document.body.append(c)
        models.push({ c, Round, draw: await stage(c) })
      }
      window.capture = (index) => {
        const part = Math.floor(index / 24)
        const at = part < 2 ? 1.3 + (index % 24) / 30 : 2 + (index - 48) / 30
        ctx.fillStyle = '#101820'
        ctx.fillRect(0, 0, 800, 820)
        ctx.font = 'bold 18px monospace'
        const title = ['Boost + great', 'Miss + retry', 'Landing'][Math.min(2, part)]
        ctx.fillStyle = '#dfff39'
        ctx.fillText(title + '    ' + at.toFixed(3) + ' s', 20, 24)
        for (const [i, { Round, c, draw }] of models.entries()) {
          const r = new Round({ speed: 1.6, direction: 1 }, () => ['right', 'lower'])
          if (part === 0 && at >= 1.515) r.advance(1.515, { action: 'boost' })
          const stage = { width: 400, height: 500 }
          if (part === 1 && at >= 1.54) r.advance(1.54, { action: 'tap', x: 300, y: 345 }, stage)
          if (part < 2 && at >= 1.6) r.advance(1.6, { action: 'tap', x: 96, y: 345 }, stage)
          r.advance(at)
          for (let j = 0; j < 2; j++) {
            window.side = !!j
            draw(r, at, 0, false)
            const x = 400 * i,
              y = 30 + 395 * j
            const bg = ctx.createLinearGradient(0, y, 0, y + 390)
            bg.addColorStop(0, '#243845')
            bg.addColorStop(0.78, '#658296')
            bg.addColorStop(0.78, '#88664d')
            bg.addColorStop(1, '#40332b')
            ctx.fillStyle = bg
            ctx.fillRect(x + 1, y, 398, 393)
            ctx.drawImage(c, x, y, 400, 400)
            ctx.fillStyle = 'white'
            ctx.fillText((i ? 'After' : 'Before') + ' / ' + (j ? 'Side' : 'Front'), x + 12, y + 24)
          }
        }
        return output.toDataURL('image/jpeg', 0.95).split(',')[1]
      }
    })
    fs.mkdirSync('.work/compare', { recursive: true })
    for (let i = 0; i < 87; i++)
      fs.writeFileSync(
        '.work/compare/' + i + '.jpg',
        Buffer.from(await page.evaluate((i) => capture(i), i), 'base64'),
      )
  } finally {
    await b.close()
  }
}
compare()
