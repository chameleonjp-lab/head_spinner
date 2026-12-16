import assert from 'node:assert/strict'
import { config, begin, leaders, shareText, shareUrl } from '../src/services.js'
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
  const intent = new URL(shareUrl(text, url))
  assert.equal(intent.searchParams.get('url'), url)
  assert.equal(intent.searchParams.get('text'), text)
  assert(text.includes('17 ' + labels.pts) && text.includes('3 ' + (id === 'ru' ? 'оборота' : labels.unit)))
  assert(!shareText(labels, null).includes('17'))
}
assert.equal(locale('ja', ['en']), 'ja')
assert.equal(locale('', ['zh-TW']), 'zh-Hant')
assert.equal(locale(null, ['xx']), 'en')
let starts = [],
  scores = []
const api = { start: (p) => starts.push(p), submit: (p) => scores.push(p) }
for (const name of ['', '   ', '　']) assert.equal(begin(name, api)(3), null)
begin('quit', api)
const end = begin('  A  ', api)
const submit = end(11)
submit()
submit()
end(12)()
await Promise.resolve()
assert.equal(new Set(starts.map((p) => p.play_id)).size, 5)
assert.equal(scores[0].name, 'A')
assert.equal(scores[0].score, 11)
assert.equal(scores[0].play_id, starts[4].play_id)
assert.equal(new Set(scores).size, 1)
assert.deepEqual(leaders([]), [])
assert.deepEqual(
  leaders([
    { name: 'x', score: 1 },
    { name: 'x', score: 2 },
    { name: 'y', score: 2 },
  ]).map((r) => r.rank),
  [1, 1, 3],
)
console.log('15 locales, X encoding, anonymous, quit, retry and ties OK')
