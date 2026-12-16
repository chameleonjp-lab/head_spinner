import assert from 'node:assert/strict'
import { config, id, shareText, shareUrl } from '../src/services.js'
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
assert.equal(new Set(Array.from({length:5}, id)).size, 5)
assert.deepEqual(Object.keys(config).sort(), ['gameUrl','lab'])
for (const labels of Object.values(languages)) {
  for (const field of ['name','rank','privacy','anonymous','sent']) assert(!(field in labels))
}
const html = (await import('node:fs')).readFileSync('index.html','utf8')
assert.doesNotMatch(html,/id="(?:name|board|status)"|class="rank"/)
