// Integration with the pinned Lab checkout and isolated SQL. Never pass requests through.
const { PGlite } = require('@electric-sql/pglite')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const pw = require('playwright')
const lab = '.work/lab/'
const base = 'http://127.0.0.1:3000/'
async function run() {
  const db = new PGlite()
  await db.exec(
    'create schema private; create table public.games(game_slug text primary key,is_active boolean); insert into public.games values (\'head_spinner\',true); create table private.lab_counted_start_modes_v1(game_slug text primary key); insert into private.lab_counted_start_modes_v1 values (\'head_spinner\'); create role anon; create role authenticated; create role service_role;',
  )
  await db.exec(
    fs.readFileSync(lab + 'docs/chameleonjp-lab/staged/fresh-batch-receiver/receiver-only.sql', 'utf8'),
  )
  const receive = async (data) =>
    (
      await db.query('select public.lab_record_play_start_batch_v1($1,$2,$3,$4) as r', [
        data.p_producer_id,
        data.p_game_slug,
        data.p_play_day,
        data.p_total,
      ])
    ).rows[0].r
  const enabled = () =>
    db.exec(
      "insert into private.lab_play_batch_modes_v1(game_slug,accepting) values ('head_spinner',true)",
    )
  const browser = await pw[process.argv[2]].launch(
    process.argv[2] === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const ctx = await browser.newContext({
      viewport: { width: 402, height: 874 },
      serviceWorkers: 'block',
    })
    const requests = [],
      unexpected = []
    let phase = 'offline'
    await ctx.route('**/*', async (r) => {
      const url = new URL(r.request().url())
      if (url.origin === new URL(base).origin && !url.pathname.startsWith('/rpc/')) {
        if (url.pathname.endsWith('/starts.js') || url.pathname.startsWith('/chameleonjp_lab/')) {
          if (phase === 'offline' && url.pathname.startsWith('/chameleonjp_lab/')) return r.abort()
          const path = url.pathname.endsWith('/starts.js')
            ? 'src/starts.js'
            : lab + url.pathname.split('/').at(-1)
          return r.fulfill({
            contentType: 'text/javascript',
            body: fs
              .readFileSync(path, 'utf8')
              .replace(/https:\/\/[^']+\.supabase\.co\/rest\/v1\/rpc\//, base + 'rpc/')
              .replace('const spinnerSince = null;', 'const spinnerSince = 1;')
              .replaceAll('https://chameleonjp.com', base.slice(0, -1)),
          })
        }
        if (url.pathname === '/src/app.js')
          return r.fulfill({
            contentType: 'text/javascript',
            body: fs
              .readFileSync('src/app.js', 'utf8')
              .replaceAll('requestAnimationFrame(frame)', 'window.tick=frame'),
          })
        return r.continue()
      }
      if (!url.pathname.endsWith('/rpc/lab_record_play_start_batch_v1')) {
        unexpected.push(url.pathname)
        return r.abort()
      }
      const data = r.request().postDataJSON()
      console.log('request', phase, data.p_total)
      requests.push(data)
      assert.deepEqual(Object.keys(data).sort(), [
        'p_game_slug',
        'p_play_day',
        'p_producer_id',
        'p_total',
      ])
      assert.equal(data.p_game_slug, 'head_spinner')
      const json = await receive(data)
      console.log(phase, json)
      if (phase === 'drop') return r.abort()
      return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json })
    })
    await ctx.addInitScript(() => {
      window.ms = 1000
      const realNow = Date.now
      window.wall = 0
      Date.now = () => realNow() + wall
      Object.defineProperty(performance, 'now', { value: () => ms })
      Element.prototype.setPointerCapture = () => {}
      window.swipe = (dx) => {
        for (const type of ['pointerdown', 'pointerup']) {
          ms += 100
          const e = new PointerEvent(type, {
            bubbles: true,
            isPrimary: true,
            pointerId: 1,
            clientX: 45 + (type === 'pointerup' ? dx : 0),
            clientY: 300,
          })
          Object.defineProperty(e, 'timeStamp', { value: ms })
          arena.dispatchEvent(e)
        }
      }
      window.rows = async () =>
        new Promise((resolve) => {
          const r = indexedDB.open('chameleonjp-lab-play-start-batch-v2')
          r.onupgradeneeded = () => {
            r.transaction.abort()
            resolve([])
          }
          r.onsuccess = () => {
            const db = r.result
            if (!db.objectStoreNames.contains('buckets')) return resolve([])
            const read = db.transaction('buckets').objectStore('buckets').getAll()
            read.onsuccess = () => { db.close(); resolve(read.result) }
          }
        })
    })
    const a = await ctx.newPage()
    const until = async (key, value) => {
      for (let i = 0; i < 140; i++) {
        const row = await a.evaluate(async () => (await rows())[0])
        if (row?.[key] === value) return
        await a.waitForTimeout(100)
      }
      throw Error(key + ' missing ' + JSON.stringify(await a.evaluate(() => rows())))
    }
    const ready = async (p) => {
      await p.goto(base)
      await p.waitForSelector('#play:enabled')
    }
    await ready(a)
    const pending = () =>
      a.evaluate(() =>
        Object.keys(localStorage).filter((k) => k.startsWith('head-spinner.pending.')),
      )
    await a.evaluate(() => {
      play.click()
      swipe(8)
    })
    assert.equal((await pending()).length, 0)
    await a.evaluate(() => swipe(180))
    const [key] = await pending()
    assert(key)
    const time = await a.evaluate((k) => localStorage.getItem(k), key)
    phase = 'disabled'
    const b = await ctx.newPage()
    await Promise.all([ready(a), ready(b)])
    await b.evaluate(() => {
      localStorage.setItem('head-spinner.name','"Private"')
      play.click()
      swipe(180)
    })
    await until('total', 2)
    // Duplicate the durable receipt after a reload.
    await a.evaluate(
      ([key, time]) => {
        localStorage.setItem(key, time)
        dispatchEvent(new Event('pageshow'))
      },
      [key, time],
    )
    await a.waitForFunction(
      () => !Object.keys(localStorage).some((k) => k.startsWith('head-spinner.pending.')),
    )
    const flush = () =>
      a.evaluate(() => {
        window.wall += 1000000
        dispatchEvent(new Event('pagehide'))
      })
    await flush()
    await until('attempts', 1)
    assert.equal((await a.evaluate(() => rows()))[0].ack, 0)
    await enabled()
    // Leave one credit in an isolated synthetic minute for a partial ACK.
    await db.exec(`insert into private.lab_play_batch_admission_v1 values
      ('head_spinner', date_trunc('minute',clock_timestamp()) + interval '2 minutes',119)`)
    phase = 'partial'
    await flush()
    await until('ack', 1)
    assert.equal((await a.evaluate(() => rows()))[0].total, 2)
    await db.exec('delete from private.lab_play_batch_admission_v1')
    phase = 'drop'
    await flush()
    await until('attempts', 2)
    phase = 'accept'
    await flush()
    await until('ack', 2)
    assert.equal(requests.length, 4)
    for (const data of requests) assert.deepEqual(data, requests[0])
    assert.deepEqual(unexpected, [])
    const total = async () =>
      Number(
        (await db.query('select play_count from private.lab_play_batch_days_v1')).rows[0]
          .play_count,
      )
    assert.equal(await total(), 2)
    const large = { ...requests[0], p_total: 36 }
    assert.equal((await receive(large)).accepted_total, 32)
    assert.equal((await receive(large)).accepted_total, 36)
    assert.equal((await receive(requests[0])).accepted_total, 36)
    assert.equal(await total(), 36)
    console.log('2 valid swipes = 2 accepted, partial 32 → 36 PASS')
  } finally {
    await browser.close()
    await db.close()
  }
}
run()
