const assert = require('node:assert/strict')
const pw = require('playwright')
async function run(engine) {
  const browser = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const p = await browser.newPage({ viewport: { width: 402, height: 874 }, locale: 'ja' })
    await p.addInitScript(() => {
      window.ms = 9000
      Object.defineProperty(performance, 'now', { value: () => ms })
      Element.prototype.setPointerCapture = () => {}
      window.tones = []
      window.writes = 0
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) {
        if (k === 'head-spinner.bestPoints') writes++
        set.call(this, k, v)
      }
    })
    await p.route('**/app.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body:
          src
            .replace('finished(round.end)', 'window.finalCounts = round.counts; finished(round.end)')
            .replaceAll('requestAnimationFrame(frame)', 'window.step = frame')
            .replace('new Round(launch)', "new Round(launch,()=>['right','lower'])") +
          '\nwindow.inspect=()=>round',
      })
    })
    await p.route('**/audio.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body: src.replace(
          'function sound(event) {',
          'function sound(event) { window.tones.push(event)',
        ),
      })
    })
    await p.goto('http://127.0.0.1:3000/' + (process.argv[3] || ''))
    await p.waitForSelector('#play:enabled')
    await p.exposeFunction('captureDelay', async (name) => {
      const revision = process.argv[3] ? 'before' : 'after'
      await p.screenshot({ path: '.work/' + engine + '-' + revision + '-' + name + '.png' })
    })
    const rows = await p.evaluate(async () => {
      const { Round } = await import('./src/game.js')
      // 201 CSS px / 402 px / 125 ms = 4 widths/s. Pin the original 2.4 rps
      // deadline and exact scores, independent of the new high-speed range.
      const r = new Round({ speed: 2.4, direction: 1 })
      r.advance(1.2)
      const D = r.mark.deadline * 1000
      const $ = (id) => document.getElementById(id)
      const rows = []
      let start, trace, box
      $('arena').getBoundingClientRect = () => box
      function fire(type, t, x, y, id = 'arena') {
        const e = new PointerEvent('pointer' + type, {
          clientX: x,
          clientY: y,
          bubbles: true,
          isPrimary: true,
          pointerId: 1,
        })
        Object.defineProperty(e, 'timeStamp', { value: start + t })
        $(id).dispatchEvent(e)
      }
      function touch(t, x = 96.48, y = 577.8, id) {
        fire('down', t, x, y, id)
        fire('up', t + 1, x, y, id)
      }
      function tick(t) {
        window.ms = start + t
        step()
        const state = inspect()
        trace.push({
          t,
          word: $('judge').textContent,
          mark: !$('mark').hidden,
          boost: !$('boost').hidden,
          tones: tones.join(' '),
          writes,
          radius: state?.mark?.outerRadius,
          deadline: state?.mark?.deadline,
          turns: state?.turns,
          counts: state?.counts,
        })
      }
      function launch() {
        box = { width: 402, height: 620, left: 0, top: 150 }
        start = ms + 200
        trace = []
        tones.length = 0
        $(rows.length ? 'again' : 'play').click()
        fire('down', -125, 40, 340)
        window.ms = start
        fire('up', 0, 241, 340)
      }
      async function finish(name) {
        tick(4050)
        tick(6100)
        tick(7000)
        if (navigator.locks) await navigator.locks.request('head-spinner.bestPoints', () => {})
        rows.push({
          name,
          trace,
          score: +document.querySelector('#result output').textContent,
          counts: window.finalCounts,
        })
      }
      for (const delay of [70, 150, 400, 450, 1120])
        for (const first of [true, false]) {
          launch()
          tick(1205)
          const at = D - 30
          window.ms = start + at + delay
          if (!first) {
            tick(D + 1)
            if (!$('mark').classList.contains('expired') || $('mark').classList.contains('retry'))
              throw Error('a closed mark still invites a new tap')
            tick(at + delay)
            if (delay === 400) await captureDelay('pending')
          }
          touch(at)
          tick(at + delay)
          if (!first && delay === 400) await captureDelay('accepted')
          await finish(delay + (first ? 'input' : 'frame'))
        }
      for (const old of [true, false]) {
        launch()
        tick(1205)
        box = { width: 402, height: 475, left: 0, top: 129 }
        tick(D - 270)
        window.ms = start + D - 230
        touch(D - (old ? 300 : 240), 96.48, old ? 577.8 : 456.75)
        tick(D - 230)
        await finish(old ? 'resizeOld' : 'resizeNew')
      }
      for (const t of [1190, 1230])
        for (const first of [true, false]) {
          launch()
          if (t > 1200 || !first) tick(1205)
          window.ms = start + t + (first ? 0 : 70)
          touch(t, 201, 810, 'boost')
          if (t < 1200 && first) tick(1205)
          tick(1300)
          await finish(t + (first ? 'now' : 'late'))
        }
      launch()
      tick(1205)
      window.ms = start + 1210
      touch(1210, 201)
      for (const t of [1210, 1610, 1630, 1650, 1660]) tick(t)
      await finish('retry')
      launch()
      tick(2400)
      tick(4100)
      rows.push({ name: 'stall', trace, aborted: !$('game').hidden && !$('hint').hidden })
      // A fresh swipe after interruption must work. Replaying the old tap after
      // committing that attempt must never reopen it or write again.
      start = ms + 200
      fire('down', -125, 40, 340)
      window.ms = start
      fire('up', 0, 241, 340)
      tick(1205)
      tick(4000)
      touch(D - 30)
      tick(4500)
      rows.push({
        name: 'closed',
        score: +document.querySelector('#result output').textContent,
        closed: !$('result').hidden,
        writes,
      })
      launch()
      tick(1205)
      tick(D + 390)
      touch(D + 390)
      tick(D + 390)
      tick(D + 740)
      tick(D + 800)
      await finish('confirmLate')
      return rows
    })
    for (const row of rows) console.log(JSON.stringify(row))
    for (const { name, trace, score, counts } of rows.slice(0, 12)) {
      if (name.startsWith('1120')) {
        assert.equal(score, 562)
        continue
      }
      const early = trace.filter((x) => x.t < 3000)
      assert(early.every((x) => x.word !== 'バッド！' && !/bad|end/.test(x.tones) && x.boost))
      assert(early.slice(0, -1).every((x) => x.mark))
      assert.equal(early.at(-1).word, 'グレイト！')
      assert.equal(early.at(-1).tones, 'start tilt great')
      assert.deepEqual(counts, { great: 1, NICE: 0, bad: 1 })
      if (!name.startsWith('resize')) assert.equal(score, 1287)
    }
    for (const { trace } of rows.slice(12, 16)) {
      assert.equal(trace[0].radius, trace[1].radius)
      assert.equal(trace[0].deadline, trace[1].deadline)
    }
    for (const i of [12, 14]) assert.equal(rows[i].trace[1].turns, rows[i + 1].trace[1].turns)
    const retry = rows[16].trace.slice(1, 6)
    assert(retry.every((x) => x.word === (x.t < retry[0].deadline * 1000 ? 'バッド！' : '')))
    assert.equal(rows[16].trace.at(-1).tones, 'start tilt bad end')
    assert(rows[17].aborted)
    assert.equal(rows[17].trace.at(-1).writes, 1)
    // confirmLate previously closed at D+390 on a fresh contact. Preserve
    // the queue for older events through D+450, then allow 340ms for Bad.
    assert.equal(rows[19].trace[2].word, '')
    assert.equal(rows[19].trace[2].tones, 'start tilt')
    assert.equal(rows[19].trace[3].word, 'バッド！')
    assert.equal(rows[19].trace[3].tones, 'start tilt bad')
    assert.equal(rows[19].trace[4].tones, 'start tilt bad end')
    assert.deepEqual(rows[18], { name: 'closed', score: 562, closed: true, writes: 1 })
  } finally {
    await browser.close()
  }
}
run(process.argv[2])
