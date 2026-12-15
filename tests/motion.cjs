const { chromium } = require('playwright')
const fs = require('node:fs')
;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } })
  p.on('pageerror', console.error)
  // Inject a side camera only in the test renderer. Keep the production skin and timing.
  await p.route('**/stage.js', async (route) => {
    const src = fs.readFileSync('src/stage.js', 'utf8')
    await route.fulfill({
      contentType: 'text/javascript',
      body: src.replace(
        'if (!initialized)',
        `
   if(window.side){
    for(let i=0;i<vertices.length;i+=9)for(const j of [i,i+3]){
      const x=vertices[j];vertices[j]=-vertices[j+2];vertices[j+2]=x
    }
   }
   if(!initialized)`,
      ),
    })
  })
  await p.route('**/app.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  fs.mkdirSync('.work', { recursive: true })
  await p.goto('http://127.0.0.1:3000/')
  await p.evaluate(async () => {
    const { Round, center } = await import('./src/game.js')
    const { stage } = await import('./src/stage.js')
    document.querySelector('#home').hidden = true
    document.querySelector('#game').hidden = false
    const canvas = document.querySelector('canvas')
    const draw = await stage(canvas)
    const gallery = document.createElement('div')
    gallery.style =
      'position:absolute;inset:0;display:grid;grid-template-columns:repeat(4,300px);background:#0b1014'
    document.body.append(gallery)
    window.sheet = (frames, side = false) => {
      window.side = side
      gallery.replaceChildren()
      for (const [label, time, options = {}] of frames) {
        const { dir = 1, speed = 1.6, tilt = 1, angle, hit, boost = [] } = options
        const r = new Round({ speed, direction: dir }, () => [tilt > 0 ? 'right' : 'left', 'lower'])
        for (const t of boost) if (t <= time) r.advance(t, { action: 'boost' })
        if (hit && time >= 1.6) {
          if (hit === 'retry')
            r.advance(1.54, { action: 'tap', x: 300, y: 345 }, { width: 400, height: 500 })
          r.advance(
            1.6,
            { action: 'tap', x: hit === 'NICE' ? 135 : 96, y: 345 },
            { width: 400, height: 500 },
          )
        }
        r.advance(time)
        if (angle !== undefined) r.turns = 2 + angle / 360
        draw(time === 0 ? null : r, time, 0, false)
        const el = document.createElement('div')
        el.style =
          'height:265px;position:relative;overflow:hidden;background:linear-gradient(#294352 0%,#5f7480 71%,#967958 71%,#4b3829)'
        const frame = document.createElement('canvas')
        frame.width = 300
        frame.height = 270
        frame
          .getContext('2d')
          .drawImage(
            canvas,
            0,
            canvas.height * 0.88 - canvas.width * 0.8,
            canvas.width,
            canvas.width * 0.9,
            0,
            0,
            300,
            270,
          )
        if (label.startsWith('L ') || label.startsWith('R ')) {
          const ctx = frame.getContext('2d')
          const { x, y } = center(r.mark, { width: 300, height: 270 })
          ctx.strokeStyle = '#dfff39'
          ctx.lineWidth = 2
          for (const radius of [r.mark.innerRadius, r.mark.outerRadius]) {
            ctx.beginPath()
            ctx.arc(x, y, radius, 0, 2 * Math.PI)
            ctx.stroke()
          }
        }
        el.append(frame)
        const text = document.createElement('b')
        text.style = 'position:absolute;top:0;left:4px;font:14px monospace'
        text.textContent = label + ' ' + time.toFixed(3) + 's'
        el.append(text)
        gallery.append(el)
      }
    }
  })
  const shot = async (name, frames, side = false) => {
    await p.evaluate((a) => sheet(...a), [frames, side])
    await p.screenshot({ path: '.work/' + name + '.jpg', quality: 94 })
  }
  const match = { hit: 'great', boost: [1.515] }
  const motion = [0, 0.038, 0.15, 1.48, 1.55, 1.6, 1.67, 1.78, 3.95, 4.4, 4.64, 4.96].map((t) => [
    'M1',
    t,
    match,
  ])
  const fall = [2.08, 2.18, 2.28, 2.38, 2.48, 2.58, 2.68, 2.78, 2.88, 2.98, 3.08, 3.18].map((t) => [
    'Land',
    t,
  ])
  for (const side of [false, true]) {
    await shot(side ? 'side' : 'motion', motion, side)
    await shot(side ? 'side-fall' : 'fall', fall, side)
  }
  await shot('tilt', [
    ...[-1, 1].flatMap((tilt) =>
      [0, 90, 180, 270].map((angle) => [tilt < 0 ? 'L ' + angle : 'R ' + angle, 1.93, { angle, tilt }]),
    ),
    ...[[], [0.6], [0.4, 0.5, 0.6], [0.42, 0.48, 0.54, 0.6]].map((boost) => [
      'Boost x' + boost.length,
      0.72,
      { angle: 15, boost },
    ]),
  ])
  await shot(
    'recover',
    ['great', 'NICE', 'retry', 'timeout'].flatMap((hit) =>
      [1.56, 1.68, 1.83].map((t) => [
        hit,
        t,
        { hit: hit === 'timeout' ? null : hit, angle: 0, boost: [1.515] },
      ]),
    ),
  )
  await shot(
    'fast',
    [-1, 1].flatMap((dir) =>
      Array.from({ length: 6 }, (_, i) => [dir < 0 ? 'CCW' : 'CW', 0.4 + i / 60, { speed: 8.5, dir }]),
    ),
  )
  await b.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
