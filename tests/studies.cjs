// Prepare .work/base with git archive as described in docs/finale.
const pw = require('playwright'),
  fs = require('node:fs')
const dir = '.work/finale/'
fs.mkdirSync(dir, { recursive: true })
async function run() {
  const b = await pw.chromium.launch()
  try {
    const p = await b.newPage({ viewport: { width: 402, height: 874 }, locale: 'ja' })
    p.on('pageerror', console.error)
    await p.route('**/app.js', async (r) => {
      const src = await (await r.fetch()).text()
      await r.fulfill({
        contentType: 'text/javascript',
        body:
          src.replaceAll('requestAnimationFrame(frame)', '') +
          `
     window.drawStudy=(home,view)=>{
       window.view=view
       draw(null,0,0,home)
       return canvas.toDataURL()
     }
    `,
      })
    })
    await p.route('**/stage.js', async (r) => {
      const src = await (await r.fetch()).text()
      await r.fulfill({
        contentType: 'text/javascript',
        body: src.replace(
          '    if (!initialized) {',
          `
      if(window.view && canvas.isConnected) {
        const [angle,top,zoom,hand]=window.view
        const origin=hand==null?[0,15,0]:p.limbs[hand].wrist
        const c=Math.cos(angle),s=Math.sin(angle),u=Math.cos(top),v=Math.sin(top)
        for(let i=0;i<vertices.length;i+=9){
          const x=vertices[i]-origin[0], y=vertices[i+1]-origin[1], z=vertices[i+2]-origin[2]
          const depth=-x*s+z*c
          vertices[i]=(x*c+z*s)*zoom
          vertices[i+1]=(y*u-depth*v)*zoom+65
          vertices[i+2]=(depth*u+y*v)*zoom
          const a=vertices[i+3], b=vertices[i+4], d=vertices[i+5]
          vertices[i+3]=a*c+d*s
          vertices[i+4]=b*u-(-a*s+d*c)*v
          vertices[i+5]=(-a*s+d*c)*u+b*v
        }
      }
      if (!initialized) {`,
        ),
      })
    })
    for (const path of ['.work/base/', '']) {
      await p.goto('http://127.0.0.1:3000/' + path)
      await p.waitForSelector('#play:enabled')
      for (const home of [true, false]) {
        if (!home) await p.click('#play')
        const views = [
          [0, 0, 1.48],
          [1.57, 0, 1.38],
          [-1.57, 0, 1.38],
          [0, 0.85, 1.42],
          [0, 1.32, 1.14],
          [0, 1.20, 3.8, 0],
          [0, 1.20, 3.8, 1],
        ]
        for (const [i, view] of views.entries()) {
          const url = await p.evaluate(([home, view]) => drawStudy(home, view), [home, view])
          fs.writeFileSync(
            dir + 'arms' + Number(home) + Number(!path) + i + '.png',
            Buffer.from(url.split(',')[1], 'base64'),
          )
        }
      }
    }
    for (let n = 1; n <= 25; n++) {
      const url = await p.evaluate(async (n) => {
        const { scoreCard } = await import('./src/card.js'),
          { languages } = await import('./src/i18n.js')
        const png = await scoreCard(
          { spins: n * 10, score: 2343 },
          languages.ja,
          'https://chameleonjp.com/head_spinner/',
        )
        return new Promise((resolve) => {
          const f = new FileReader()
          f.onload = () => resolve(f.result)
          f.readAsDataURL(png)
        })
      }, n)
      fs.writeFileSync(
        dir + 'p' + String(n).padStart(2, '0') + '.png',
        Buffer.from(url.split(',')[1], 'base64'),
      )
    }
  } finally {
    await b.close()
  }
}
run()
