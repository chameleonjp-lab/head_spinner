import { victoryPose } from './choreography.js'
import { stage } from './stage.js'
import { tier } from './result.js'

// One detached drawing surface. Copy synchronously after drawing, before
// yielding to PNG encoding, so concurrent cards cannot exchange frames.
let portrait
export async function scoreCard(end, labels, url, onPortrait) {
  const { score, spins } = end
  const level = tier(end)
  let dancer
  try {
    const render = await (portrait ??= stage(document.createElement('canvas'), 640))
    dancer = render(null, 0, 0, false, true, victoryPose(level))
  } catch (error) {
    portrait = null
    throw error
  }
  // The transparent WebGL buffer is only valid during this turn.
  try {
    onPortrait?.(dancer, level)
  } catch {
    // A missing 2D backdrop must not interrupt sharing.
  }
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 630
  const g = canvas.getContext('2d')
  const lime = '#dbff39'
  const white = '#f7faf0'
  const glow = g.createRadialGradient(890, 318, 0, 890, 318, 620)
  glow.addColorStop(0, '#49605b')
  glow.addColorStop(0.5, '#1a3034')
  glow.addColorStop(1, '#0c131a')
  g.fillStyle = glow
  g.fillRect(0, 0, 1200, 630)
  const x = 880
  g.save()
  g.translate(x, 320)
  g.rotate(-0.28)
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = i % 5 === 0 ? '#dbff3960' : '#c5e8eb28'
    g.lineWidth = i % 5 === 0 ? 4 : 2
    g.beginPath()
    g.moveTo(262, 0)
    g.lineTo(i % 5 === 0 ? 290 : 272, 0)
    g.stroke()
    g.rotate(Math.PI / 30)
  }
  g.restore()
  for (let i = 0; i < 4; i++) {
    g.beginPath()
    g.ellipse(x, 541, 104 + i * 34, 15 + i * 6, -0.016, i * 1.4, i * 1.4 + 4.9)
    g.strokeStyle = [lime, '#fbfff0', '#65f7ff', '#dbff3980'][i]
    g.lineWidth = 7 - i
    g.stroke()
  }
  for (let i = 1; i <= Math.min(160, 46 + spins); i++) {
    const a = 2.4 * i
    const r = 90 + ((i * 107) % 204)
    const y = 520 - ((i * 73) % 230)
    g.strokeStyle = [lime, white, '#73ecff'][i % 3]
    g.lineWidth = 2 + (i % 4)
    g.beginPath()
    g.moveTo(x + r * Math.cos(a), y)
    g.lineTo(x + (r + 15) * Math.cos(a), y - (i % 22))
    g.stroke()
  }
  g.drawImage(dancer, x - 300, 0, 600, 600)
  function text(value, font, color, left, baseline, maxWidth) {
    g.font = font
    g.fillStyle = color
    g.fillText(value, left, baseline, maxWidth)
  }
  g.save()
  g.transform(1, 0, -0.16, 1, 20, 0)
  text('HEAD', '66px Anton, sans-serif', white, 65, 115, 148)
  text('SPINNER', '66px Anton, sans-serif', lime, 223, 115, 242)
  g.restore()
  text(labels.spinUnit(spins), 'bold 28px sans-serif', '#b2c8cc', 71, 213, 250)
  text(String(spins), '185px Anton, sans-serif', lime, 62, 399, 500)
  text(
    score + ' ' + labels.pointUnit(score),
    'bold 44px system-ui, sans-serif',
    white,
    70,
    479,
    500,
  )
  text(url.replace(/^https:\/\//, ''), 'bold 26px sans-serif', '#b2c8cc', 71, 568, 489)
  try {
    return await new Promise((resolve, reject) => {
      // A busy browser can resume encoding just after 4 s. Keep the text
      // fallback bounded, and let menu.js reject a superseded presentation.
      const timer = setTimeout(() => resolve(null), 6000)
      try {
        canvas.toBlob(blob => {
          clearTimeout(timer)
          resolve(blob?.size && blob.type === 'image/png' ? blob : null)
        }, 'image/png')
      } catch (error) {
        clearTimeout(timer)
        reject(error)
      }
    })
  } finally {
    canvas.width = canvas.height = 0
  }
}
