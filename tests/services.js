import assert from 'node:assert/strict'
import { config, id, shareText, shareUrl, updateBest } from '../src/services.js'
import { languages, locale } from '../src/i18n.js'
assert.equal(config.gameUrl, 'https://chameleonjp.com/head_spinner/')
assert.equal(config.lab, 'https://chameleonjp.com/chameleonjp_lab/')
assert.equal(new URL(shareUrl('test', config.gameUrl)).searchParams.get('url'), config.gameUrl)
assert.equal(Object.keys(languages).length, 15)
for (const [id, labels] of Object.entries(languages)) {
  assert(Object.values(labels).every(Boolean))
  assert.equal(locale(null, [id]), id)
  const text = shareText(labels, { score: 17, spins: 3 })
  const url = 'https://example.invalid/?a=4&b=9'
  for (const body of [shareText(labels, null), text]) {
    assert.equal(body.match(/#ヘッドスピナー/g)?.length, 1)
    assert(body.endsWith('\n#ヘッドスピナー'))
    const intent = new URL(shareUrl(body, url))
    assert.equal(intent.hash, '')
    assert.equal(intent.searchParams.get('url'), url)
    assert.equal(intent.searchParams.get('text'), body)
  }
  assert(text.includes('17 ' + labels.pts) && text.includes('3 ' + (id === 'ru' ? 'оборота' : labels.unit)))
  assert(!shareText(labels, null).includes('17'))
}
assert.equal(locale('ja', ['en']), 'ja')
assert.equal(locale('', ['zh-TW']), 'zh-Hant')
assert.equal(locale(null, ['xx']), 'en')
assert.equal(new Set(Array.from({length:5}, id)).size, 5)
assert.deepEqual(Object.keys(config).sort(), ['gameUrl','lab'])
for (const labels of Object.values(languages)) {
  for (const field of ['name','rank','privacy','anonymous','sent']) assert(!(field in labels))
}
const html = (await import('node:fs')).readFileSync('index.html','utf8')
assert.doesNotMatch(html,/id="(?:name|board|status)"|class="rank"/)

// Exercise the same comparison without Web Locks. Browser tests cover real locks.
const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
const locks = Object.getOwnPropertyDescriptor(navigator, 'locks')
try {
  Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined })
  for (const [key, rounds] of [
    ['bestTurns', [6, 12, 10, 12, 13]],
    ['bestPoints', [1200, 2600, 2200, 2600, 2900]],
  ]) {
    let stored = null, seen = 0, blocked = false, denied = false
    const writes = []
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem() {
          if (denied) throw new DOMException('blocked', 'SecurityError')
          return stored
        },
        setItem(k, value) {
          writes.push([k, Number(value)])
          if (blocked) throw new DOMException('full', 'QuotaExceededError')
          stored = value
        },
      },
    })
    function play(n) {
      let badge
      updateBest(n, seen, (best, updated) => {
        seen = best
        badge = updated
      }, key)
      return [seen, Number(stored), badge]
    }
    const trace = rounds.map((n, index) => {
      blocked = index === 1
      return play(n)
    })
    console.log(key, 'memory / disk / record', trace)
    const [first, high, , , last] = rounds
    assert.deepEqual(trace, [
      [first, first, true], [high, first, false], [high, high, false],
      [high, high, false], [last, last, true],
    ])
    assert.deepEqual(writes, [first, high, high, last].map(n => ['head-spinner.' + key, n]))
    stored = String(last + 3)
    denied = true
    assert.deepEqual(play(last + 2), [last + 2, last + 3, false])
    denied = false
    assert.deepEqual(play(last + 1), [last + 3, last + 3, false])
    assert.equal(writes.length, 4)
  }
} finally {
  if (locks) Object.defineProperty(navigator, 'locks', locks)
  else delete navigator.locks
  if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
  else delete globalThis.localStorage
}
