// Only the intercepted test module can inject snapshots. No game URL switches.
const { chromium, webkit } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const out = '.work/gallery'
fs.mkdirSync(out, { recursive: true })
async function run(engine) {
  const b = await (engine === 'webkit' ? webkit : chromium).launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await b.newPage({
      viewport: { width: 402, height: 874 },
      locale: 'ja',
      isMobile: true,
      hasTouch: true,
    })
    p.on('pageerror', console.log)
    await p.route('**/app.js', async (r) => {
      const src = await (await r.fetch()).text()
      await r.fulfill({
        contentType: 'text/javascript',
        body:
          src
            .replaceAll('requestAnimationFrame(frame)', '')
            .replace('} catch (error) {', '} catch (error) {console.error(error);') +
          `
   window.testScene=(n,age=1,type='',t=0)=>{
     if(screen!=='game')show('game')
     round=accepted=new Round({speed:12,direction:1},()=>['right','upper'])
     round.phase=0
     round.drag=0
     clock=round.time=13.5+t
     round.limit=20
     round.score=28526
     round.spins=n
     round.turns=n+t*3.1
     round.burstSpeed=12
     round.milestoneAt=n>=10?round.time-age:-Infinity
     if(n%30===0)round.cheerAt=round.time-age
     if(n%100===0 && n)round.bonusAt=round.time-age
     if(type==='mark'){
       round.mark={side:1,lower:false,outerRadius:40,innerRadius:24,window:.46,deadline:clock+.33,at:clock-.13,misses:0}
       start=performance.now()-clock*1000
     } else if(type){
       round.judgment={word:type,at:clock,points:type==='great'?300:type==='NICE'?130:0}
       if(type==='great')round.judgment.target={side:1,lower:false,outerRadius:40}
     }
     paint()
   }
   window.done=()=>{started();round.end={spins:103,score:26285};result()}
   `,
      })
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text())
    })
    await p.goto('http://127.0.0.1:3000/')
    await p.waitForSelector('#play:enabled', { timeout: 7000 })
    const snap = async (name) => p.screenshot({ path: out + '/' + name + '.png' })
    await snap('home')
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [430, 932],
      [402, 700],
      [402, 874],
    ]) {
      await p.setViewportSize({ width, height })
      await p.evaluate(() => {
        document.querySelector('#again').click()
        testScene(115, 1, 'mark')
      })
      await snap(engine + height)
      assert(
        await p.evaluate(
          () =>
            turns.textContent === '115' &&
            timer.textContent === '6.5' &&
            document.querySelector('#hud output').textContent === '28526' &&
            !mark.hidden,
        ),
      )
      await p.evaluate(() => done())
      await snap(engine + 'result' + height)
      assert(
        await p.evaluate(
          () =>
            resultSpins.textContent === '103' &&
            document.querySelector('#result output').textContent === '26285' &&
            back.getBoundingClientRect().bottom <= innerHeight,
        ),
      )
    }
    for (const n of [0, 50, 100, 150, 200, 250, 300, 301, 350, 399, 400, 420]) {
      await p.evaluate((n) => testScene(n, 2), n)
      assert.equal(await p.isVisible('#sparks'), n > 300)
      await p.locator('#studio').screenshot({ path: out + '/' + engine + n + '.png' })
      if ([150, 300, 301, 399, 400, 420].includes(n)) {
        await p.evaluate((n) => testScene(n, n === 399 ? 0.78 : 0.21, 'great'), n)
        assert.equal(await p.isVisible('#cheer'), n % 30 === 0)
        assert.equal(await p.isVisible('#bonus'), n % 100 === 0)
        assert(await p.isVisible('#pop'))
        await snap(engine + 'hit' + n)
      }
    }
    if (process.argv.includes('film')) {
      for (let i = 0; i < 60; i++) {
        const t = i / 30
        await p.evaluate((t) => testScene(200 + Math.floor(t * 3.1), t, '', t), t)
        assert.equal(await p.isVisible('#sparks'), t < 0.59)
        await snap('frame' + i)
      }
      for (const type of ['great', 'NICE', 'bad']) {
        await p.evaluate((type) => testScene(250, 2, type), type)
        await snap(type)
      }
    }
  } finally {
    await b.close()
  }
}
run(process.argv[2] || 'chromium')
