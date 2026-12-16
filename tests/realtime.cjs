const assert = require('node:assert/strict')
const pw = require('playwright')
// Linux RSS of this test's browser process tree. Shared pages may be counted twice.
function residentKiB() {
  if (process.platform !== 'linux') return null
  const processes = require('node:child_process')
    .execFileSync('ps', ['-eo', 'pid=,ppid=,rss=,comm='], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
  function children(id) {
    return processes.reduce(
      (sum, [pid, parent, kib, cmd]) =>
        +parent === id && cmd !== 'ps' ? sum + Number(kib) + children(+pid) : sum,
      0,
    )
  }
  return children(process.pid)
}
async function run(engine, base) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await b.newPage({
      viewport: { width: 402, height: 874 },
      isMobile: true,
      hasTouch: true,
      locale: 'ja',
    })
    p.setDefaultTimeout(6000)
    await p.addInitScript(() => {
      const data = (window.samples = {
        draw: [],
        input: [],
        frames: [],
        sound: [],
        judgment: [],
        burst: [],
      })
      let last, hit
      document.addEventListener(
        'pointerdown',
        (e) => {
          if (e.target.closest('#arena')) hit = e.timeStamp
        },
        true,
      )
      new MutationObserver(() => {
        if (hit && document.querySelector('#judge')?.textContent === 'グレイト！') {
          data.judgment.push(performance.now() - hit)
          hit = null
        }
      }).observe(document, { subtree: true, childList: true })
      document.addEventListener(
        'pointerdown',
        (e) => {
          if (e.pointerType === 'touch') data.input.push(performance.now() - e.timeStamp)
        },
        true,
      )
      const play = OscillatorNode.prototype.start
      OscillatorNode.prototype.start = function (...args) {
        data.sound.push(this.frequency.value)
        return play.apply(this, args)
      }
      const frame = (t) => {
        if (!document.getElementById('boost')?.hidden) {
          if (last) data.frames.push(t - last)
          if (last && window.burst) data.burst.push(t - last)
          last = t
        } else last = null
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    await p.route('**/src/app.js', async (route) => {
      const source = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body: source.replace(
          'draw = await stage(canvas)',
          `
      const render=await stage(canvas)
      draw=(...args)=>{
        const then=performance.now()
        const result=render(...args)
        if(args[0])samples.draw.push(performance.now()-then)
        return result
      }`,
        ),
      })
    })
    await p.goto(base)
    await p.tap('#play')
    const cdp = engine === 'chromium' ? await p.context().newCDPSession(p) : null
    const memory = async () => (cdp ? (await cdp.send('Runtime.getHeapUsage')).usedSize : null)
    const heap = [await memory()],
      rss = [residentKiB()]
    for (let i = 0; i < 3; i++) {
      await p.waitForSelector('#hint')
      await p.waitForTimeout(300)
      if (cdp) {
        // Schedule the physical gesture without adding the renderer's
        // acknowledgment latency to the duration between touch events.
        const dispatch = []
        for (const [type, x] of [
          ['touchStart', 60],
          ['touchMove', 290],
          ['touchEnd', null],
        ]) {
          dispatch.push(
            cdp.send('Input.dispatchTouchEvent', {
              type,
              touchPoints: x ? [{ x, y: 350 }] : [],
            }),
          )
          await p.waitForTimeout(35)
        }
        await Promise.all(dispatch)
      } else {
        await p.mouse.move(60, 350)
        await p.mouse.down()
        await p.mouse.move(290, 350)
        await p.waitForTimeout(70)
        await p.mouse.up()
      }
      const center = await p.evaluate(
        () =>
          new Promise((resolve) => {
            const target = document.querySelector('#mark')
            const observer = new MutationObserver(() => {
              if (!target.hidden) {
                observer.disconnect()
                const r = target.getBoundingClientRect()
                resolve([r.x + r.width / 2, r.y + r.height / 2])
              }
            })
            observer.observe(target, { attributes: true })
            setTimeout(() => resolve(null), 3500)
          }),
      )
      if (!center)
        console.log(
          i,
          await p.evaluate(() => [
            document.body.innerText,
            samples.frames.slice(-15),
            samples.draw.slice(-10),
          ]),
        )
      assert(center)
      await p.touchscreen.tap(...center)
      await p.evaluate(() => {
        window.burst = true
        const pad = document.querySelector('#boost')
        let n = 0
        const timer = setInterval(() => {
          for (const type of ['pointerdown', 'pointerup'])
            pad.dispatchEvent(
              new PointerEvent(type, { pointerId: 92, clientX: 201, clientY: 810, bubbles: true, isPrimary: true }),
            )
          if (++n === 6) {
            clearInterval(timer)
            window.burst = false
          }
        }, 1000 / 6)
      })
      await p.touchscreen.tap(201, 810)
      await p.touchscreen.tap(201, 810)
      await p.waitForSelector('#again')
      assert.equal(await p.evaluate(() => samples.judgment.length), i + 1)
      await p.tap('#again')
      heap.push(await memory())
      rss.push(residentKiB())
      assert.equal(await p.textContent('#hud output'), '0')
    }
    console.log({ heap, rss })
    const data = await p.evaluate(() => samples)
    assert(data.sound.length > 10)
    for (const [key, values] of Object.entries(data)) {
      values.sort((a, b) => a - b)
      console.log(
        engine,
        base,
        key,
        values.length,
        values.filter((x) => x > 100).length,
        Math.max(...values),
        ...[0.5, 0.95].map((f) => values[Math.floor(values.length * f)]),
      )
    }
  } finally {
    await b.close()
  }
}
run(process.argv[2], 'http://127.0.0.1:3000/' + (process.argv[3] || ''))
