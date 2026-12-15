import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { dancer } from '../src/model.js'
// Instrument the archived renderer at existing mesh boundaries only.
const base = pathToFileURL('.work/base/src/').href
const src = readFileSync('.work/base/src/model.js', 'utf8')
  .replace('./pose.js', base + 'pose.js')
  .replace('let v = 0', 'const ranges={}\n  let v = 0')
  .replace('    shell(\n      root,', '    ranges.cap=[v*9]\n    shell(\n      root,')
  .replace('      88,\n    )', '      88,\n    )\n    ranges.cap[1]=v*9')
  .replace(
    '      hand(l)\n      shoe(l)',
    `
      const start=v*9
      hand(l)
      const sole=v*9
      shoe(l)
      ranges['hand'+l.sign]=[start,sole]
      ranges['shoe'+l.sign]=[sole,v*9]`,
  )
  .replace('return { vertices:', 'return { ranges, vertices:')
const old = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))
console.log('version,relative_s,yaw_deg,cap_cm,hand_minus_cm,hand_plus_cm,shoe_minus_cm,shoe_plus_cm')
for (const [version, path, model] of [
  ['before', base, old.dancer],
  ['after', '../src/', dancer],
]) {
  const { Round } = await import(path + 'game.js')
  const { pose } = await import(path + 'pose.js')
  const mesh = model(readFileSync('assets/head.bin').buffer)
  const r = new Round({ speed: 0.86, direction: -1 }, () => ['right', 'upper'])
  r.advance(1.2)
  const end = r.mark.deadline
  for (let i = -6; i <= 60; i++) {
    const t = end + i / 60
    r.advance(t)
    const p = pose(r, t)
    const { vertices, ranges } = mesh(p)
    const floor = (part) => {
      let min = Infinity
      const [start, end] = ranges[part]
      for (let k = start + 1; k < end; k += 9) min = Math.min(min, vertices[k])
      return min
    }
    console.log(
      version +
        ',' +
        [i / 60, (p.yaw * 180) / Math.PI, ...['cap', 'hand-1', 'hand1', 'shoe-1', 'shoe1'].map(floor)]
          .map((x) => Number(x.toFixed(5)))
          .join(','),
    )
  }
}
