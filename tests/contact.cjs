const assert = require('node:assert/strict')
const pw = require('playwright')
const base = 'http://127.0.0.1:3000/' + (process.argv[3] || '')
async function test(engine) {
  const b = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const page = await b.newPage({
      viewport: { width: 402, height: 874 },
      isMobile: true,
      hasTouch: true,
    })
    page.on('pageerror', console.error)
    await page.addInitScript(() => {
      window.ms = 9000
      Object.defineProperty(performance, 'now', { value: () => ms })
      window.tones = []
      window.records = 0
      Element.prototype.setPointerCapture = () => {}
    })
    await page.route('**/src/app.js', async (route) => {
      const source = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body:
          source.replace('finished(round.end)', 'window.records++; finished(round.end)') +
          '\nwindow.inspect=()=>round',
      })
    })
    await page.route('**/src/audio.js', async (route) => {
      const source = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body: source.replace(
          'function sound(event) {',
          'function sound(event) { window.tones.push(event)',
        ),
      })
    })
    await page.goto(base)
    await page.waitForSelector('#play:enabled')
    const rows = await page.evaluate(async () => {
      const { Round } = await import('./src/game.js')
      // 201 CSS px / 402 px / 125 ms = 4 widths/s. Pin the original 2.4 rps
      // deadline and exact scores, independent of the new high-speed range.
      const r = new Round({ speed: 2.4, direction: 1 })
      r.advance(1.2)
      const deadline = 1000 * r.mark.deadline
      const tick = (at) =>
        new Promise((done) => {
          window.ms = at
          requestAnimationFrame(() => requestAnimationFrame(() => done()))
        })
      const el = (id) => document.getElementById(id)
      const fire = (type, time, x, y, id = 'arena', pointerId = 1, isPrimary = true) => {
        if (id === 'boost') {
          const b = el(id).getBoundingClientRect()
          x = b.left + b.width / 2
          y = b.top + b.height / 2
        }
        const e = new PointerEvent('pointer' + type, {
          pointerId,
          isPrimary,
          pointerType: 'touch',
          bubbles: true,
          clientX: x,
          clientY: y,
        })
        Object.defineProperty(e, 'timeStamp', { value: time })
        const target = id ? el(id) : document.elementFromPoint(x, y)
        target.dispatchEvent(e)
      }
      const rows = []
      for (const scenario of [
        'immediate',
        'input',
        'frame',
        'exactInput',
        'lateInput',
        'previous',
        'resume',
        'longBoost',
        'exact',
        'late',
        'miss',
        'early',
        'boost',
        'cancel',
      ]) {
        const start = ms + 200
        el(rows.length ? 'again' : 'play').click()
        if (scenario === 'cancel') {
          fire('down', ms, 40, 340)
          fire('cancel', ms + 10, 300, 340)
          fire('up', ms + 20, 300, 340)
          if (inspect()) throw Error('cancelled swipe')
        }
        fire('down', start - 125, 40, 340)
        window.ms = start + (scenario === 'cancel' ? 70 : 0)
        fire('up', start, 241, 340)
        const origin = inspect().phase
        await tick(start + (scenario === 'miss' ? 1205 : 1300))
        const box = el('mark').getBoundingClientRect()
        const x = box.x + box.width / 2,
          y = box.y + box.height / 2
        if (scenario === 'previous') {
          fire('down', start - 4500, x, y)
          fire('up', start - 4490, x, y)
          if (inspect().judgment) throw Error('old gesture accepted')
        }
        let paused = 0
        if (scenario === 'resume') {
          Object.defineProperty(document, 'hidden', { value: true, configurable: true })
          document.dispatchEvent(new Event('visibilitychange'))
          paused = 12000
          await tick(ms + paused)
          delete document.hidden
          el('resume').click()
          fire('down', ms - 20, x, y)
          fire('up', ms, x, y)
          if (inspect().judgment) throw Error('resume scored')
        }
        let at = start + paused + deadline - 30
        if (scenario.startsWith('exact')) at = start + deadline
        if (scenario.startsWith('late')) at = start + deadline + 0.01
        if (['early', 'cancel'].includes(scenario)) at = start + 1250
        if (scenario === 'miss') at = start + 1210
        window.ms = Math.max(ms, at + (['immediate', 'miss'].includes(scenario) ? 0 : 70))
        if (['frame', 'exact', 'late', 'boost'].includes(scenario)) await tick(ms)
        const id = ['boost', 'longBoost'].includes(scenario) ? 'boost' : 'arena'
        fire('down', at, scenario === 'miss' ? 201 : x, y, id)
        if (scenario === 'longBoost') {
          await tick(ms + 300)
          fire('down', ms, x, y, id)
        }
        fire('up', ms, x, y, id)
        await tick(scenario === 'miss' ? start + deadline / 2 + 610 : ms)
        const state = inspect()
        const row = {
          scenario,
          origin: origin * 1000 - start,
          word: el('judge').textContent,
          end: !!state.end,
          bad: state.counts.bad,
          boosts: state.boosts.length,
          premature: records - rows.length,
        }
        // Show the next target before advancing beyond its deadline.
        if (state.counts.great) await tick(start + paused + 4050)
        await tick(start + paused + 5500)
        await tick(start + paused + 6800)
        rows.push({ ...row, records, tones: tones.splice(0).join(' ') })
      }
      // Replay overlapping contacts using the visible button and circle. A
      // second finger is non-primary even if the first one is later lifted.
      const mid = (id) => {
        const r = el(id).getBoundingClientRect()
        return [r.left + r.width / 2, r.top + r.height / 2]
      }
      const touch = (id, type, xy, primary = false) => fire(type, ms, ...xy, null, id, primary)
      el('again').click()
      fire('down', ms, 40, 340)
      window.ms += 80
      fire('up', ms, 300, 340)
      const start = ms
      const pad = mid('boost')
      for (let i = 1; i <= 10; i++) {
        window.ms = start + 100 * i
        touch(11, 'down', pad, true)
        if (i < 10) touch(11, 'up', pad, true)
      }
      await tick(start + 1300)
      const first = mid('mark')
      touch(11, 'move', first, true)
      touch(12, 'down', pad)
      touch(12, 'up', pad)
      if (inspect().judgment || tones.filter((t) => t === 'boost').length !== 10)
        throw Error('slide, hold or overlapping boost counted twice')
      touch(13, 'down', first)
      touch(11, 'up', pad, true)
      touch(14, 'down', pad)
      touch(14, 'cancel', pad)
      touch(15, 'down', pad)
      touch(15, 'up', pad)
      await tick(ms + 10)
      if (el('judge').dataset.grade !== 'great' || !el('mark').hidden)
        throw Error('boost blocked balance')
      // Keep the successful finger down until the next target. No automatic hit.
      await tick(start + inspect().next * 1000 + 20)
      if (!inspect().mark || inspect().counts.great !== 1) throw Error('hold scored again')
      const [x, y] = mid('mark')
      touch(16, 'down', [x + 34, y])
      touch(17, 'down', pad)
      touch(16, 'up', [x + 34, y])
      touch(17, 'up', pad)
      touch(13, 'up', first)
      await tick(ms + 10)
      if (
        el('judge').dataset.grade !== 'NICE' ||
        inspect().counts.bad ||
        tones.filter((t) => t === 'boost').length !== 13
      )
        throw Error('balance blocked boost or changed the hit area')
      // A simultaneous second tap cannot undo a miss. Releasing the balance
      // contact alone must allow a retry without interrupting the boost hold.
      await tick(start + inspect().next * 1000 + 20)
      const third = mid('mark')
      const outside = [innerWidth - third[0], third[1]]
      touch(21, 'down', pad, true)
      touch(22, 'down', outside)
      touch(23, 'down', third)
      touch(23, 'up', third)
      if (inspect().mark?.misses !== 1 || inspect().counts.bad !== 1)
        throw Error('overlapping balance attempts were not isolated')
      touch(22, 'cancel', outside)
      window.ms += 50
      touch(24, 'down', third)
      touch(24, 'up', third)
      touch(21, 'up', pad, true)
      if (inspect().mark || inspect().counts.great !== 2 || inspect().counts.bad !== 1)
        throw Error('cancelled contact blocked retry')
      return rows
    })
    console.table(rows)
    for (const [i, row] of rows.entries()) {
      assert(Math.abs(row.origin) < 1e-7)
      assert.equal(row.premature, 0)
      assert.equal(row.records, i + 1)
      if (['early', 'cancel'].includes(row.scenario))
        assert(!row.end && !row.bad && row.word !== 'Great!')
      else if (['boost', 'longBoost'].includes(row.scenario)) {
        assert.equal(row.boosts, 1)
        assert.equal(row.tones.split(' ').filter((t) => t === 'boost').length, 1)
      } else if (['exact', 'late', 'exactInput', 'lateInput', 'miss'].includes(row.scenario)) {
        assert.equal(row.word, '') // provisional fall: no Bad until D+450
        assert(row.end && row.bad === 1)
        assert.equal(row.tones.split(' ').filter((t) => t === 'bad').length, 1)
        assert.equal(row.tones.split(' ').filter((t) => t === 'end').length, 1)
      } else assert(!row.end && row.word === 'Great!')
    }
  } finally {
    await b.close()
  }
}
test(process.argv[2] || 'chromium')
