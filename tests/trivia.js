import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { languages } from '../src/i18n.js'
import { spinTrivia, tier } from '../src/result.js'

const keys = Array.from({ length: 296 }, (_, i) => String(i + 5))
const dir = 'src/trivia/'
const locales = Object.keys(languages)
assert.equal(locales.length, 15)
assert.deepEqual(readdirSync(dir).sort(), locales.map((lang) => lang + '.json').sort())

// Inspect all key tokens before parsing the object, including escaped duplicates.
function parse(raw) {
  const seen = new Set()
  for (const [, token] of raw.matchAll(/("(?:[^"\\]|\\.)*")\s*:/g)) {
    const key = JSON.parse(token)
    assert(!seen.has(key), 'duplicate key ' + key)
    seen.add(key)
  }
  assert.deepEqual([...seen].sort(), [...keys].sort())
  const data = JSON.parse(raw)
  assert.deepEqual(Object.keys(data), keys)
  return data
}
assert.throws(() => parse(String.raw`{"5":"abc","\u0035":"def"}`), /duplicate key 5/)

// Bind each localized set to its language, independently of JSON formatting.
const hashes = {
  de: 'a5b9c72215bd204025156c7d8a44180ce05f337f426cc0abdc27cc0a6aac8a33',
  en: '2abd3a5c00d2e90b9ee2beb0806b157aa6b1362bb5c8609de8445d4ae711cab9',
  es: '061fa1e5d12876f65ec6dacf9bc01eb8012d912ca69b05a883ac4e9a3f185d64',
  fr: 'ef1ba6457d97ccb1a1d8e537c4115ac1a6b0b1944dec31fb8e8bb3f9f8aee6f8',
  id: '7d8468f7bf5734cc0deb31bf408c5192d2d87147cb5a29233e58e219cdead420',
  it: '49f7861858b18bc545101622934ffb42b120d193862d20244a54606f8fb02d7b',
  ja: '9516382035b2db4007a59fc48be9d7fa4de8cbc920f02b1b1b7b7bdbdae2a5e2',
  ko: 'debee0238874a7d6800579de2285cb4239afef673827b8f83a665b5799ad3a31',
  'pt-BR': 'e76be200bd2d9d0de77812d6568714057cbd73a291c86cb9c67e38df66640dcb',
  ru: 'e50693cdd40a89cda81de0b6b64bd896ab8d17d78a6acad8fee40fce2b9116fe',
  th: '2b4f419e5c31ba15ef12cbeda765c0a8fe8e6d86c8b29b7aa3981f2df2d339f1',
  tr: 'efad03caa673f0879f2ec896ad26fa1562da7a3ddb15285b6556fc3b140ff22f',
  vi: '5cdafdcefc83cd5cc63d3d4425f8c140f9a234cd6807b3bea32f4b26b03c5f33',
  'zh-Hans': 'cbbdc9916dcbae6078f737f966093439fcab851ed4fb82dd19b3abddf6eb6f24',
  'zh-Hant': 'ca5e04ae17dab02596de5a4a760ebe0841a99c9ce0e16caff763ccb4dab5003e',
}

const boundaries = [
  [0, 1],
  [4, 1],
  [5, 1],
  [9, 1],
  [10, 1],
  [19, 1],
  [20, 2],
  [24, 2],
  [99, 9],
  [100, 10],
  [101, 10],
  [124, 12],
  [125, 12],
  [137, 13],
  [249, 24],
  [250, 25],
  [299, 25],
  [300, 25],
  [301, 25],
  [400, 25],
]
for (const lang of locales) {
  const data = parse(readFileSync(dir + lang + '.json', 'utf8'))
  for (const key of keys) {
    const line = data[key]
    assert(typeof line === 'string' && line.trim() && !/[\r\n]/.test(line), lang + key)
    assert(line.includes(key), lang + key)
    assert.equal(spinTrivia(data, Number(key)), line)
    if (lang !== 'ja') assert.doesNotMatch(line, /[ぁ-んァ-ヶ]/)
  }
  const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex')
  assert.equal(hash, hashes[lang], lang)
  for (const [spins, pose] of boundaries) {
    for (const score of [0, 82043]) {
      const end = { spins, score, turns: 33.7 }
      assert.equal(spinTrivia(data, end.spins), data[spins] ?? '')
      assert.equal(tier(end), pose)
    }
  }
  for (const value of [-1, 4.9, 5.1, 24.5, 299.9, NaN, Infinity, null, undefined, '24', [24], {}])
    assert.equal(spinTrivia(data, value), '')
}
for (const lines of [
  null,
  undefined,
  {},
  'x'.repeat(25),
  Array(25).fill('x'),
  { 24: '  ' },
  { 24: 3 },
])
  assert.equal(spinTrivia(lines, 24), '')
console.log('trivia:', locales.length, '×', keys.length)
