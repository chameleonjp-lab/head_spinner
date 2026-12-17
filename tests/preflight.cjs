const assert = require('node:assert/strict')
const pw = require('playwright')
const fs = require('node:fs')
const engine = process.argv[2]
const base = 'http://127.0.0.1:3000'
async function run() {
  const b = await pw[engine].launch(engine === 'webkit' && process.env.WK ? {executablePath:process.env.WK} : {})
  try {
    const p = await b.newPage({locale:'ja',serviceWorkers:'block'})
    p.setDefaultTimeout(8500)
    const external = []
    let triviaRequests = 0
    await p.route('**/*', async r => {
      const u = new URL(r.request().url())
      if (u.origin !== base) { external.push(u.hostname); return r.abort() }
      if (u.pathname === '/src/trivia/ja.json' && !triviaRequests++) return r.abort()
      if (u.pathname === '/src/app.js') return r.fulfill({contentType:'text/javascript',body:
        fs.readFileSync('src/app.js','utf8')+
        `window.demo=score=>{reset();started();round={end:{spins:6,score}};result()};window.screenForTest=show`})
      if (u.pathname === '/src/starts.js') return r.fulfill({contentType:'text/javascript',body:
        'window.ids=[];export function countStart(id){ids.push(id)}'})
      return r.continue()
    })
    await p.goto(base)
    await p.waitForSelector('#play:enabled')
    await p.evaluate(() => {
      window.enc = HTMLCanvasElement.prototype.toBlob
      Object.defineProperty(navigator,'share',{value:undefined})
      play.click()
    })
    for (const [width,height] of [[320,568],[390,844],[402,874],[430,932],[320,460],[360,640],[375,667],[402,700],[768,1024],[874,402],[1280,800]]) {
      await p.setViewportSize({width,height})
      const bad = await p.evaluate(async () => {
        const {languages} = await import('/src/i18n.js')
        document.documentElement.style.fontSize='200%'
        const bad=[]
        for (const [lang,l] of Object.entries(languages)) {
          document.documentElement.lang=lang
          for(const msg of [l.swipe,l.longer,l.interrupted]) {
            hint.textContent=msg
            const r=hint.getBoundingClientRect()
            if (r.bottom>innerHeight || r.left<0 || r.right>innerWidth || hint.scrollWidth>hint.clientWidth+1 || arena.clientHeight<44) bad.push([lang,msg,r.bottom,arena.clientHeight])
          }
        }
        return bad
      })
      assert.deepEqual(bad,[],width+' '+JSON.stringify(bad.slice(0,3)))
    }
    await p.setViewportSize({width:320,height:460})
    await p.evaluate(() => {
      screenForTest('home')
      document.documentElement.lang='ja'
    })
    await p.locator('#play').scrollIntoViewIfNeeded()
    await p.evaluate(() => {
      play.click()
      Element.prototype.setPointerCapture=()=>{}
      window.fire=(id,type,x=45)=>{
        arena.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:id===1,pointerId:id,clientX:x,clientY:170}))
      }
    })
    for(const order of [[1,2],[2,1]]) {
      await p.evaluate(()=>{fire(1,'pointerdown');fire(1,'pointermove',121);fire(2,'pointerdown')})
      await p.waitForTimeout(100)
      await p.evaluate(order=>order.forEach(id=>fire(id,'pointerup',230)),order)
      assert.equal(await p.evaluate(()=>ids.length),0)
    }
    await p.evaluate(()=>{fire(1,'pointerdown');fire(1,'lostpointercapture');fire(1,'pointerup',230);fire(1,'pointerdown');fire(1,'pointercancel',230)})
    assert.equal(await p.evaluate(()=>ids.length),0)
    for (const mode of ['null','throw','timeout']) {
      await p.evaluate(mode=>{
        HTMLCanvasElement.prototype.toBlob=cb=>{
          if(mode==='throw') throw Error('encoder')
          if(mode==='null') cb(null)
          else window.late=cb
        }
        demo(123)
      },mode)
      await p.waitForSelector('#result .share:enabled')
      await p.waitForFunction(()=>trivia.textContent.length>0)
      assert.equal(triviaRequests,2)
      await p.click('#result .share')
      assert.equal(await p.locator('dialog img').count(),0)
      assert.match(await p.inputValue('dialog textarea'),/123/)
      await p.evaluate(()=>HTMLCanvasElement.prototype.toBlob=enc)
      await p.click('dialog p button:first-child')
      await p.waitForSelector('#result .share:enabled')
      await p.evaluate(()=>window.late?.(new Blob(['stale'])))
      await p.click('#result .share')
      await p.waitForSelector('dialog img')
      await p.evaluate(()=>document.querySelector('dialog img').decode())
      assert.equal(await p.evaluate(()=>document.querySelector('dialog img').naturalWidth),1200)
      await p.click('dialog > button')
    }
    // A valid callback can arrive just after four seconds on loaded browsers.
    // The same PNG must remain available without a manual retry.
    await p.evaluate(()=>{
      HTMLCanvasElement.prototype.toBlob=function(cb,...args) {
        const png = this.toDataURL('image/png').split(',')[1]
        const bytes = Uint8Array.from(atob(png), c=>c.charCodeAt(0))
        setTimeout(()=>cb(new Blob([bytes], {type:'image/png'})),4300)
      }
      demo(456)
    })
    await p.waitForSelector('#result .share:enabled')
    await p.evaluate(()=>HTMLCanvasElement.prototype.toBlob=enc)
    await p.click('#result .share')
    assert.equal(await p.locator('dialog img').count(),1,'late PNG should be available')
    await p.evaluate(()=>document.querySelector('dialog img').decode())
    assert.equal(await p.evaluate(()=>document.querySelector('dialog img').naturalWidth),1200)
    await p.click('dialog > button')
    assert.deepEqual(external,[])
    console.log(engine,'11 sizes × 15 languages × 3 hints, contact cancellation, trivia retry and PNG recovery PASS')
  } finally {await b.close()}
}
run()
