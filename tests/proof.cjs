// Diagnostic injection exists only in this loopback test, never in the shipped game.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const pw = require('playwright')
const engine = process.argv[2]
const folder = '.work/proof'
fs.mkdirSync(folder, { recursive: true })
async function run() {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    for (const real of [false, true]) {
      const p = await b.newPage({
        viewport: { width: 402, height: 874 },
        locale: 'ja',
        isMobile: true,
        hasTouch: true,
      })
      p.on('pageerror', (e) => {
        console.error(e)
        process.exitCode = 1
      })
      await p.route('**/*', async (route) => {
        const u = new URL(route.request().url())
        if (u.origin !== 'http://127.0.0.1:3000') return route.abort()
        if (u.pathname !== '/src/app.js') return route.continue()
        let src = fs
          .readFileSync('src/app.js', 'utf8')
          .replace('new Round(launch)', "new Round(launch,()=>['right','lower'])")
          .replace('finished(round.end)', 'window.records++;finished(round.end)')
          .replace('function contact(ms, input)', 'function scoreContact(ms, input)')

        if (!real) src = src.replaceAll('requestAnimationFrame(frame)', 'window.step=frame')
        src += `
          window.log=[]; window.records=0
          let play=0,circle=0,reason
          function contact(ms,input){return reason=scoreContact(ms,input)}
          const snapshot=(type,e={})=>({
            play,circle,type,id:e.pointerId,stamp:e.timeStamp,received:performance.now(),start,
            x:e.clientX,y:e.clientY,dom:e.target?.id,trusted:e.isTrusted,
            shown:layouts[0]?.at,deadline:round?.mark?.deadline,at:clock,boostFinger,balanceFinger,
            count:fingers.size,preview:round?.counts,confirmed:accepted?.counts,score:accepted?.score,
            next:accepted?.next,waiting,reason,end:accepted?.end,word:judge.textContent,
            status:document.querySelector('#contactStatus').textContent,records
          })
          let before
          document.addEventListener('pointerdown',e=>{
            reason=paused?'paused':stamp(e)<inputFloor?'stale':fingers.has(e.pointerId)?'held':'ignored'
            before=snapshot('before',e)
            const layout=controls.findLast(l=>l.at<=stamp(e))
            if(layout){
              before.region=region(layout,e.clientX,e.clientY)
              reason=before.region==='margin'?'margin':'occupied'
            }
          },true)
          document.addEventListener('pointerdown',e=>{
            const row=snapshot('down',e)
            log.push({...row,region:before.region,shown:before.shown,deadline:before.deadline,
              boostDelta:+(reason==='accepted'&&before.region==='boost'),
              scoreDelta:(row.score??0)-(before.score??0),judgment:accepted?.judgment})
          })
          for(const type of ['pointerup','pointercancel','lostpointercapture'])
            document.addEventListener(type,e=>log.push(snapshot(type,e)))
          window.beginTest=()=>{show('game');play++;circle=0}
          window.note=(id)=>{if(id==='normal')circle++;const row=snapshot(id);log.push(row);return row}
        `
        return route.fulfill({ contentType: 'text/javascript', body: src })
      })
      if (!real)
        await p.addInitScript(() => {
          window.ms = 10000
          Object.defineProperty(performance, 'now', { value: () => ms })
          Element.prototype.setPointerCapture = () => {}
        })
      await p.goto('http://127.0.0.1:3000/')
      await p.waitForSelector('#play:enabled')
      if (!real) {
        await p.evaluate(() => {
          beginTest()
          window.fire = (id, x, y, t, type = 'down') => {
            window.ms = 10125 + t
            const e = new PointerEvent('pointer' + type, {
              bubbles: true,
              pointerId: id,
              isPrimary: id === 1,
              pointerType: 'touch',
              clientX: x,
              clientY: y,
            })
            Object.defineProperty(e, 'timeStamp', { value: ms })
            document.elementFromPoint(x, y).dispatchEvent(e)
          }
          fire(1, 40, 340, -125)
          fire(1, 241, 340, 0, 'up')
        })
        for (const [id, t] of [
          ['normal', 1210],
          ['held', 1280],
          ['retry', 1350],
          ['pending', 1670],
          ['fall', 2110],
          ['result', 3300],
        ]) {
          const row = await p.evaluate(
            ([id, t]) => {
              if (id === 'held') {
                fire(1, 200, 810, 1240)
                fire(2, 280, 540, 1250)
                fire(3, 96, 580, 1260)
              }
              if (id === 'retry') fire(2, 280, 540, 1310, 'cancel')
              if (id === 'pending') fire(4, 200, 810, 1660)
              window.ms = 10125 + t
              step()
              return note(id)
            },
            [id, t],
          )
          console.log(engine, id, row.status, row.word, row.records)
          if (id === 'result') assert.equal(row.records, 1)
          else await p.screenshot({ path: folder + '/' + engine + '-' + id + '.png' })
        }
      } else {
        const cdp = engine === 'chromium' ? await p.context().newCDPSession(p) : null
        if (cdp)
          await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
        const touch = (type, pts) =>
          cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })),
          })
        for (const edge of [false, true])
          for (const reverse of [false, true]) {
            await p.evaluate(() => beginTest())
            if (cdp) {
              const down = touch('touchStart', [[40, 340]])
              await p.waitForTimeout(60)
              const move = touch('touchMove', [[241, 340]])
              await p.waitForTimeout(80)
              await Promise.all([down, move, touch('touchEnd', [])])
            } else {
              await p.mouse.move(40, 340)
              await p.mouse.down()
              await p.waitForTimeout(140)
              await p.mouse.move(241, 340)
              await p.mouse.up()
            }
            await p.waitForSelector('#mark', { state: 'attached' })
            const [pad, mark] = await p.evaluate(
              (edge) =>
                new Promise((resolve) => {
                  function frame() {
                    const m = document.querySelector('#mark')
                    if (m.hidden) return requestAnimationFrame(frame)
                    const a = m.getBoundingClientRect(),
                      b = document.querySelector('#boost').getBoundingClientRect()
                    note('normal')
                    resolve([
                      [201, b.top + (edge ? -17 : b.height / 2)],
                      [a.left + a.width / 2, a.top + a.height / 2],
                    ])
                  }
                  frame()
                  setTimeout(() => resolve([]), 5000)
                }),
              edge,
            )
            if (!mark)
              console.log(
                'no visible mark',
                await p.evaluate(() => [log.slice(-4), document.body.innerText]),
              )
            assert(mark)
            const pair = reverse ? [mark, pad] : [pad, mark]
            if (cdp) {
              await touch('touchStart', pair)
              await touch('touchEnd', [])
            } else {
              await p.mouse.move(...pair[0])
              await p.mouse.down()
              await p.touchscreen.tap(...pair[1])
              await p.mouse.up()
            }
            const row = await p.evaluate(() => note('pair'))
            console.log(engine, edge, reverse, row.confirmed)
            assert.equal(row.confirmed?.great, 1)
            assert.equal(row.confirmed.bad, 0)
            const events = await p.evaluate(() =>
              log.filter((e) => e.play === log.at(-1).play && e.type === 'down').slice(-2),
            )
            assert(events.every((e) => e.trusted))
            assert.equal(
              events.reduce((n, e) => n + e.boostDelta, 0),
              +!edge,
            )
          }
      }
      fs.writeFileSync(
        folder + '/' + engine + (real ? '-real' : '-fixed') + '.json',
        JSON.stringify(await p.evaluate(() => log), null, 2),
      )
      await p.close()
    }
  } finally {
    await b.close()
  }
}
run()
