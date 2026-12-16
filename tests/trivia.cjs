// Serve the repository on port 3000. Test hooks stay in the intercepted module.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const pw = require('playwright')
const engine = process.argv[2]
const proof = process.argv.includes('proof')
const out = '.work/trivia/' + engine
const ja = require('../src/trivia/ja.json')
const sizes = [[402,874], [320,568], [390,844], [430,932]]

// Compare original text colors with every background pixel in each line's
// DOM Range (including the empty space between glyphs). No shadow credit.
async function contrast(p, label) {
  const ranges = await p.evaluate(() => {
    const walker = document.createTreeWalker(document.querySelector('#result'), NodeFilter.SHOW_TEXT)
    const range = document.createRange(), ranges = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      if (!node.textContent.trim()) continue
      range.selectNodeContents(node)
      const style = getComputedStyle(node.parentElement)
      const large = parseFloat(style.fontSize) >= (Number(style.fontWeight) >= 700 ? 18.67 : 24)
      for (const rect of range.getClientRects()) {
        if (rect.width) ranges.push({
          ...rect.toJSON(), text:node.textContent, color:style.color, large,
        })
      }
    }
    return ranges
  })
  const sheet = await p.addStyleTag({content:'#result * {color: transparent !important}'})
  const png = await p.screenshot({fullPage:true})
  await sheet.evaluate(el => el.remove())
  const worst = await p.evaluate(async ({ranges,src}) => {
    const img = new Image()
    img.src = src
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const g = canvas.getContext('2d')
    g.drawImage(img,0,0)
    const pixels = g.getImageData(0,0,img.width,img.height).data
    const luminance = rgb => rgb.reduce((sum,c,i) => {
      const v = c / 255
      return sum + [0.2126,0.7152,0.0722][i] * (v <= 0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4)
    },0)
    const worst = {}
    for (const {text,color,large,left,right,top,bottom} of ranges) {
      const fg = luminance(color.match(/\d+/g).map(Number))
      const key = large ? 'large' : 'normal'
      for (let y=Math.max(0,Math.floor(top)); y<Math.min(bottom,img.height); y++) {
        for (let x=Math.max(0,Math.floor(left)); x<Math.min(right,img.width); x++) {
          const offset = (y*img.width+x)*4
          const rgb = Array.from(pixels.subarray(offset,offset+3))
          const bg = luminance(rgb)
          const ratio = (Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05)
          if (!worst[key] || ratio < worst[key].ratio) worst[key] = {ratio,text,color,rgb,x,y}
        }
      }
    }
    return worst
  }, {ranges, src:'data:image/png;base64,'+png.toString('base64')})
  return {label,...worst}
}

async function run() {
  const browser = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await browser.newPage({
      locale: 'ja', isMobile: true, hasTouch: true, viewport: {width:402,height:874},
    })
    p.setDefaultTimeout(10000)
    p.on('pageerror', console.error)
    const loads = []
    p.on('request', r => {
      if (r.url().includes('/trivia/')) loads.push(r.url().split('/').pop())
    })
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true })
      Object.defineProperty(navigator, 'share', { configurable:true, value: data => window.shared = data })
    })
    await p.route('**/app.js', async route => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body: src.replaceAll('requestAnimationFrame(frame)', '') + `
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
    await p.goto(process.env.BASE_URL || 'http://127.0.0.1:3000/')
    await p.waitForSelector('#play:enabled')
    await p.evaluate(() => document.fonts.ready)
    assert.deepEqual(loads, ['ja.json'])
    fs.mkdirSync(out,{recursive:true})
    const ready = () => p.waitForSelector('#result .share:enabled')
    const demo = async n => {
      await p.evaluate(n => demo(n),n)
      await ready()
      assert.equal(await p.textContent('#trivia'), ja[n] || '')
      assert.equal(await p.isHidden('#trivia'), !ja[n])
      assert(await p.isVisible('#portrait'))
      assert(await p.evaluate(() => document.activeElement === document.querySelector('#result h2')))
    }
    const ratios = []
    const shot = async n => {
      await demo(n)
      await p.screenshot({path:out+'/'+n+'.png'})
      ratios.push(await contrast(p,n))
      await p.tap('#result .share')
      const png = await p.evaluate(async () => {
        const file = shared.files[0]
        const reader = new FileReader()
        return new Promise(resolve => {
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.readAsDataURL(file)
        })
      })
      fs.writeFileSync(out+'/'+n+'-card.png', Buffer.from(png,'base64'))
    }
    if (proof) {
      for (const n of [10,24,30,40,50,60,70,80,90,100,110,124,125,130,140,150,160,170,180,190,200,210,220,230,249,250,300,301])
        await shot(n)
    }
    if (proof) {
      for (const [width,height] of sizes.slice(1)) {
        await p.setViewportSize({width,height})
        for (const n of [24,124,300,301]) {
          await demo(n)
          ratios.push(await contrast(p,width+'-'+n))
          await p.screenshot({path:out+'/'+width+'-'+n+'.png'})
        }
      }
      fs.writeFileSync(out+'/contrast.json',JSON.stringify(ratios,null,2))
      assert.deepEqual(ratios.filter(r => r.normal.ratio < 4.5 || r.large.ratio < 3),[])
    }
    await demo(124)
    // Measure proportional glyphs using the browser's selected fonts.
    const languages = await p.evaluate(() => Array.from(language.options, o => o.value))
    const matrix = []
    for (const lang of languages) {
      const data = require('../src/trivia/' + lang + '.json')
      const n = await p.evaluate(async ({ lang, data }) => {
        switchTo(lang)
        await document.fonts.ready
        const g = document.createElement('canvas').getContext('2d')
        const style = getComputedStyle(trivia)
        g.font = style.fontSize + ' ' + style.fontFamily
        const width = k => g.measureText(data[k]).width
        return Number(Object.keys(data).sort((a,b) => width(b) - width(a))[0])
      }, {lang,data})
      await p.evaluate(n => demo(n,123456),n)
      await ready()
      await p.waitForFunction(line => trivia.textContent === line,data[n])
      // Stress both badges, even for a score lower than the preceding fixture.
      await p.evaluate(() => { record.hidden = turnRecord.hidden = false })
      for (const [width,height] of sizes) {
        await p.setViewportSize({width,height})
        await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
        const metrics = await p.evaluate(() => {
          const box = el => el.getBoundingClientRect()
          const a = box(resultSpins), b = box(document.querySelector('.finalTurns span'))
          const buttons = [...document.querySelectorAll('#result button')].filter(el => !el.hidden)
          return {
            row: a.left >= 0 && a.right < b.left && b.right <= innerWidth && b.top < a.bottom,
            lines: Math.round(box(trivia).height / parseFloat(getComputedStyle(trivia).lineHeight)),
            fits: trivia.scrollWidth <= trivia.clientWidth && box(portrait).width > 0,
            reachable: buttons.every(el => {
              const {x,y,width,height} = box(el)
              return width >= 44 && height >= 44 && document.elementFromPoint(x+width/2,y+height/2) === el
            }),
            bottom: box(back).bottom,
          }
        })
        matrix.push({width,lang,n,...metrics})
        if (proof && (lang === 'ja' || width === 320))
          await p.screenshot({path:out+'/'+lang+'-'+width+'.png',fullPage:true})
      }
    }
    fs.writeFileSync(out+'/matrix.json', JSON.stringify(matrix,null,2))
    assert.deepEqual(matrix.filter(m => !m.row || !m.fits || !m.reachable), [])
    console.log(engine, browser.version())
  } finally {
    await browser.close()
  }
}
run()
