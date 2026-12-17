// Pin every browser module at the canonical mount. The root development
// server can still load and instrument individual source files directly.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
const read = key => readFileSync(key, 'utf8')
const digest = key => createHash('sha256').update(read(key)).digest()
const url = key => key + '?v=' + digest(key).toString('hex')
const integrity = key => 'sha256-' + digest(key).toString('base64')
const imports = {}, hashes = {}
for (const name of readdirSync('src').sort()) {
  if (!name.endsWith('.js')) continue
  const key = 'src/' + name
  const target = '/head_spinner/' + url(key)
  imports['/head_spinner/' + key] = target
  hashes[target] = integrity(key)
}
const map = JSON.stringify({ imports, integrity: hashes }, null, 2)
const html = read('index.html')
const next = html.replace(/<script type="importmap">[^]*?<\/script>/,
  '<script type="importmap">\n' + map + '\n  </script>')
  .replace(/<link rel="stylesheet" [^>]+>/,
    `<link rel="stylesheet" href="${url('style.css')}" integrity="${integrity('style.css')}" />`)
if (!next.includes(map) || !next.includes(url('style.css'))) throw Error('Missing runtime map')
if (process.argv.includes('--write')) writeFileSync('index.html', next)
else if (next !== html) throw Error('Run node tools/runtime-map.mjs --write after editing JS/CSS')
