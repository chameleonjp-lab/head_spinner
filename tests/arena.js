import assert from 'node:assert/strict'
import { swipe } from '../src/game.js'
import { languages } from '../src/i18n.js'
import { shareText } from '../src/services.js'

for (const direction of [-1,1]) {
  const speeds = [0.55,0.20,0.10,0.07,0.05].map(duration => {
    const launch = swipe({width:400,dx:188*direction,dy:0,duration})
    assert.equal(launch.direction,direction)
    return launch.speed
  })
  console.log(direction,speeds)
  assert(speeds.every((s,i)=>!i || s>speeds[i-1]))
}
assert.equal(languages.ja.lab,'その他のゲーム')
for (const labels of Object.values(languages)) {
  const text = shareText(labels,{spins:103,score:26285})
  assert(text.indexOf('103') < text.indexOf('26285'))
}
