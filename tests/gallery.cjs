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
     round.next=Infinity
     start=performance.now()-(13.5+t)*1000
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
   // Only seed the starting state. Use Round for every crossing, extension,
   // score and hit so the video shows their actual overlap and decay.
   window.filmFrame=(n,i)=>{
     const t=i/30
     if(i===0){
       show('game')
       round=accepted=new Round({speed:3.3,direction:1},()=>['right','upper'])
       round.time=18
       round.phase=0
       round.drag=0
       round.next=18.04
       round.spins=n-1
       round.score=300*n
       round.turns=n-.72
     }
     clock=18+t
     start=performance.now()-clock*1000
     round.advance(clock)
     if(i===7){
       const rect=arena.getBoundingClientRect()
       round.advance(clock,{action:'tap',...center(round.mark,rect)},rect)
       layouts=[]
     }
     paint()
     return [round.spins,round.limit,!$('#sparks').hidden,!$('#pop').hidden]
   }
   window.recheck=()=>{
     const text=$('#cheer').textContent
     const pop=$('#pop')
     pause()
     const frozen=$('#sparks').toDataURL()
     paint()
     if(!paused || $('#sparks').toDataURL()!==frozen)throw Error("pause")
     $('#resume').click()
     if(paused || $('#cheer').textContent!==text)throw Error("resume")
     clock+=.45
     round.time=clock
     paint()
     if(!pop.hidden)throw Error("lingering ring")
     clock+=1.5
     round.time=clock
     paint()
     if(!$('#cheer').hidden || $('#sparks').hidden)throw Error("smoke / text")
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
      for (const n of [300, 400]) {
        for (let i = 0; i < 60; i++) {
          const [spins, limit, lit, ring] = await p.evaluate(([n, i]) => filmFrame(n, i), [n, i])
          assert.equal(limit, spins < n ? 20 : 25)
          assert.equal(ring, i >= 7 && i < 20)
          if (n === 300 && i <= 6) assert.equal(lit, false)
          if (spins > 300 || i === 7) assert.equal(lit, true)
          await snap('edge' + (i + (n === 400 ? 60 : 0)))
        }
      }
      for (let i = 0; i < 60; i++) {
        const [, , lit] = await p.evaluate((i) => filmFrame(200, i), i)
        assert.equal(lit, i >= 7 && i <= 24)
        await snap('frame' + i)
      }
      for (const type of ['great', 'NICE', 'bad']) {
        await p.evaluate((type) => testScene(250, 2, type), type)
        await snap(type)
      }
    }
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.evaluate(() => {
      testScene(420, 0.1, 'great')
      recheck()
      testScene(420, 0.1, 'NICE')
      if (!pop.hidden || judge.textContent !== 'Nice!') throw Error('nice')
      testScene(420, 0.1, 'bad')
      if (!pop.hidden || judge.textContent !== 'Bad!') throw Error('bad')
      testScene(420, 0.1, 'mark')
      if (mark.hidden || turns.textContent !== '420') throw Error('target')
      done()
      if (!sparks.hidden || !cheer.hidden || !pop.hidden) throw Error('result')
      back.click()
      if (!sparks.hidden || !cheer.hidden || !pop.hidden) throw Error('home')
    })
  } finally {
    await b.close()
  }
}
run(process.argv[2] || 'chromium')
