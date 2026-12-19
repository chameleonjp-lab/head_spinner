const assert = require('node:assert/strict')
const fs = require('node:fs')
const engine = process.argv[2]
const base = 'http://127.0.0.1:3000'
async function run() {
  const browser = await require('playwright')[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const page = await browser.newPage({ hasTouch: true, locale: 'ja', viewport: { width: 320, height: 460 } })
    page.on('pageerror', e => { throw e })
    await page.route('**/*', r => {
      const u = new URL(r.request().url())
      if (u.origin !== base) return r.abort()
      const js = body => r.fulfill({ contentType: 'text/javascript', body })
      if (u.pathname === '/src/starts.js') return js('export function countStart(){window.starts++}')
      if (u.pathname === '/src/stage.js') return js('export async function stage(){return ()=>true}')
      if (u.pathname === '/src/app.js') return js(fs.readFileSync('src/app.js','utf8')
        .replaceAll('requestAnimationFrame(frame)', 'window.tick=frame') +
        '\nwindow.state=()=>({round,paused,screen})')
      if (u.pathname.endsWith('.mp3')) return r.abort()
      return r.continue()
    })
    await page.addInitScript(() => {
      window.ms = 5000
      window.starts = 0
      Object.defineProperty(Event.prototype, "timeStamp", { get: () => ms })
      Object.defineProperty(performance, 'now', { value: () => ms })
      Element.prototype.setPointerCapture = () => {}
      window.step = time => { window.ms += time; tick() }
      window.finger = (type, id, x) => {
        const e = new PointerEvent('pointer' + type, {
          pointerId: id, isPrimary: id === 1, pointerType: 'touch', bubbles: true, clientX: x, clientY: 220,
        })
        Object.defineProperty(e,'timeStamp',{value: ms})
        arena.dispatchEvent(e)
      }
    })
    await page.goto(base)
    await page.waitForSelector('#play:enabled')
    await page.focus('#play')
    const press = key => page.keyboard.press(key)
    const focus = () => page.evaluate(() => document.activeElement.id)
    await press('Enter')
    const before = await page.evaluate(() => ({
      home: !!document.querySelector('#standbyHome'), focus: document.activeElement.id,
    }))
    console.log(engine, before)
    assert(before.home)
    assert.equal(before.focus, 'standbyHome')
    await page.evaluate(() => {
      finger('down',1,31)
      finger('down',2,99)
      standbyHome.click()
      standbyHome.click()
      play.click()
      step(120)
      finger('up',2,120)
      finger('up',1,240)
    })
    assert.equal(await page.evaluate(() => starts), 0)
    await page.evaluate(() => {
      finger('down', 1, 35)
      // Changing the swipe axis, even temporarily, must invalidate this gesture.
      arena.style.width = '90%'
      dispatchEvent(new Event('resize'))
      arena.style.width = ''
      step(125)
      finger('up', 1, 232)
    })
    assert.equal(await page.evaluate(() => starts), 0)
    await press('Escape')
    assert.equal(await focus(), 'play')
    await press('Enter')
    await press('ArrowLeft')
    assert.equal(await focus(), 'boost')
    assert.equal(await page.evaluate(() => starts), 1)
    assert(await page.isHidden('#standbyHome'))
    await press('Escape')
    assert.equal(await page.evaluate(() => state().screen), 'game')
    await page.keyboard.down('b')
    await page.keyboard.down('b')
    await page.keyboard.up('b')
    assert.equal(await page.evaluate(() => state().round.boosts.length), 1)
    await page.evaluate(() => {
      step(100)
      boost.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, pointerId:8,
        clientX:boost.getBoundingClientRect().x + 25, clientY:boost.getBoundingClientRect().y + 25}))
      boost.dispatchEvent(new PointerEvent('pointerup', {bubbles:true, pointerId:8}))
      boost.dispatchEvent(new MouseEvent('click', {bubbles:true,detail:1}))
      boost.click() // A device also synthesizes a detail=0 activation after pointerup.
      step(1110)
    })
    assert.equal(await page.evaluate(() => state().round.boosts.length), 2)
    const key = await page.evaluate(() => {
      const m = state().round.mark
      return (m.lower ? 'ad' : 'qe')[m.side > 0 ? 0 : 1]
    })
    await press(key)
    const judgment = await page.evaluate(() => state().round.judgment)
    console.log(engine, key, judgment)
    assert.equal(judgment.word, 'great')
    assert(judgment.points > 150 && judgment.points < 230)
    await page.evaluate(() => dispatchEvent(new Event('pagehide')))
    assert.equal(await focus(), 'resume')
    await press('Enter')
    assert.equal(await focus(), 'boost')
    await page.evaluate(() => { step(1500); step(1800); step(1500) })
    assert.equal(await page.evaluate(() => state().screen), 'result')
    await page.focus('#again')
    await press('Enter')
    await page.evaluate(() => { keysMode.click(); startRight.click(); step(1210) })
    assert.equal(await page.evaluate(() => starts), 2)
    const wrong = await page.evaluate(() => state().round.mark.side > 0 ? 'e' : 'q')
    await page.evaluate(k => document.querySelector('[data-aim="' + k + '"]').click(), wrong)
    assert.equal(await page.evaluate(() => state().round.judgment.word), 'bad')
    await page.evaluate(() => { step(2200); step(1500) })
    await page.focus('#back')
    await press('Enter')
    assert.equal(await focus(), 'play')
    assert.equal(await page.evaluate(() => starts), 2)
    console.log(engine, 'standby cancel, keyboard, alternative click, pause, retry, home PASS')
  } finally { await browser.close() }
}
run()
