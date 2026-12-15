// Compare the same pose, number of spins and burst duty on two checkouts.
// Serve a git archive of 169ef7c in .work/base, run without concurrent tests.
const { execFileSync } = require('node:child_process')
const pw = require('playwright')
const assert = require('node:assert/strict')
function rss() {
  const tree = execFileSync('ps', ['-eo', 'pid=,ppid=,rss='], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .map((s) => s.trim().split(/\s+/).map(Number))
  const children = (id) =>
    tree.reduce((n, [pid, ppid, kb]) => n + (ppid === id ? kb + children(pid) : 0), 0)
  return Math.round(children(process.pid) / 1024)
}
async function run(engine, base) {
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
    await p.route('**/app.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body:
          src.replaceAll('requestAnimationFrame(frame)', '') +
          `
    let selection=0
    Math.random=()=>((selection++)%4)/4
    const active=new Set()
    window.maxSongs=0
    const proto=AudioBufferSourceNode.prototype
    const begin=proto.start,stop=proto.stop
    proto.start=function(...args){
      if(this.loop){active.add(this);maxSongs=Math.max(maxSongs,active.size)}
      return begin.apply(this,args)
    }
    proto.stop=function(...args){active.delete(this);return stop.apply(this,args)}
    window.song=()=>active.size
    window.go=()=>{
      round=accepted=new Round({speed:12,direction:1})
      round.phase=0
      round.drag=0
      started()
      playMusic()
    }
    window.finish=()=>{
      round.end={reason:'time',spins:100,score:20000}
      stopMusic()
      result()
    }
    window.latency=[]
    document.addEventListener('pointerdown',event=>{
      if(event.target===boost)latency.push(performance.now()-event.timeStamp)
    },true)
    window.measure=async n=>{
      latency.length=0
      start=0
      round.limit=Infinity
      round.next=Infinity
      round.mark=null
      accepted=round
      const frames=[]
      let last
      round.spins=n
      round.burstSpeed=12
      for(let i=0;i<64;i++){
        const t=await new Promise(requestAnimationFrame)
        if(i>=12)frames.push(t-last)
        last=t
        clock=round.time=t/1000
        round.spins=n
        round.turns=n+(t*.012)%1
        round.milestoneAt=Math.floor(t/850)*.85
        paint()
      }
      frames.sort((a,b)=>a-b)
      return {n,fps:Math.round(frames.length*1000/frames.reduce((a,b)=>a+b)),p50:Math.round(frames[26]),p95:Math.round(frames[49])}
    }
    `,
      })
    })
    await p.goto('http://127.0.0.1:3000/' + base)
    await p.click('#play')
    for (let i = 0; i <= 10; i++) {
      if (i) await p.evaluate(() => document.querySelector('#again').click())
      await p.evaluate(() => go())
      await p.waitForFunction(() => song() === 1, null, { timeout: 10000 })
      if (!i)
        for (const n of [20, 350, 400]) {
          const frames = p.evaluate((n) => measure(n), n)
          await p.waitForTimeout(350)
          for (let tap = 0; tap < 6; tap++) {
            await p.touchscreen.tap(201, 810)
            await p.waitForTimeout(100)
          }
          const data = await frames
          const inputs = await p.evaluate(() => latency.slice().sort((a, b) => a - b))
          assert.equal(inputs.length, 6)
          console.log(engine, base, data, 'input ms', ((inputs[2] + inputs[3]) / 2).toFixed(1))
        }
      if ([0, 5, 10].includes(i))
        console.log(
          engine,
          base,
          i,
          'RSS MiB',
          rss(),
          'peak songs',
          await p.evaluate(() => maxSongs),
        )
      await p.evaluate(() => finish())
      await p.waitForSelector('#result .share:enabled')
      assert(await p.evaluate(() => maxSongs === 1 && !song()))
    }
  } finally {
    await b.close()
  }
}
;(async () => {
  for (const engine of ['chromium', 'webkit'])
    for (const base of ['.work/base/', '']) await run(engine, base)
})()
