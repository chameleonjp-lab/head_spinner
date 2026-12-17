// Loaded only if a WebGL2 context is unavailable at startup. Project the
// same animated mesh and use a depth buffer so crossed limbs occlude correctly.
import { shirtLabel } from './light.js'
import { build, palette, venueIndex } from './venue.js'

function context(canvas) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('unsupported')
  return ctx
}

function shade(points, mesh, scaleX, scaleY, cx, cy, level) {
  const { vertices: v, gloss, printUV } = mesh
  const tint = level ? parseInt(palette[level].slice(1), 16) : 0
  for (let i = 0, j = 0; i < v.length; i += 9, j += 8) {
    points[j] = cx + v[i] * scaleX
    points[j + 1] = cy - (v[i + 1] - .145 * v[i + 2]) * scaleY
    points[j + 2] = v[i + 2] + .145 * v[i + 1]
    let x = v[i + 3], y = v[i + 4], z = v[i + 5]
    const inv = (z + .145 * y < 0 ? -1 : 1) / (Math.sqrt(x*x + y*y + z*z) || 1)
    x *= inv
    y *= inv
    z *= inv
    const key = Math.max(0, -.74*x + .45*y + .18*z + .115)
    const face = Math.min(1, .99*z + .144*y)
    const edge = (1 - face) ** 3
    const cool = Math.max(0, .9*x + .216*y - .386*z) ** 2
    const skin = gloss[j/8] >= 108 && gloss[j/8] < 143
    const fill = .11 * face + (skin ? .135 : 0)
    const light = Math.max(.45, Math.min(1, .45 + v[i+1] * .07))
    const glint = .33 * edge * key + (skin ? .13 : .044) *
      Math.max(0, -.503*x + .393*y + .77*z) ** 18
    const rim = edge * (.22 + .48 * cool) / 255
    points[j+3] = 255 * light * (v[i+6]*(.52+.065*y+fill+.82*key)+glint+.26*cool+(tint>>16)*rim)
    points[j+4] = 255 * light * (v[i+7]*(.51+.173*y+fill+.67*key)+.82*glint+.32*cool+((tint>>8)&255)*rim)
    points[j+5] = 255 * light * (v[i+8]*(.53+.28*y+fill+.45*key)+.61*glint+.39*cool+(tint&255)*rim)
    points[j+6] = printUV[j/4] * 255
    points[j+7] = printUV[j/4+1] * 255
  }
}

export function rasterizer(canvas) {
  const ctx = context(canvas)
  const print = context(shirtLabel()).getImageData(0, 0, 256, 256).data
  let frame, depth, p
  return (mesh, pixels, w, h, origin, parity, level) => {
    const width = canvas.width, height = canvas.height
    if (ctx.isContextLost?.() || !width || !height) throw Error('graphics')
    if (frame?.width !== width || frame.height !== height) {
      frame = ctx.createImageData(width, height)
      depth = new Float32Array(width * height)
    }
    const { data } = frame
    data.fill(0)
    depth.fill(-Infinity)
    p ??= new Float32Array(mesh.vertices.length / 9 * 8)
    shade(p, mesh, pixels * width/w, pixels * height/h, width/2-.5, (1-origin)*height/2-.5, level)
    const ids = mesh.indices
    for (let t = 0; t < ids.length; t += 3) {
      const a = ids[t]*8, b = ids[t+1]*8, c = ids[t+2]*8
      const x = p[a], y = p[a+1]
      const left = Math.max(0, Math.ceil(Math.min(x, p[b], p[c])))
      const right = Math.min(width-1, Math.floor(Math.max(x, p[b], p[c])))
      if (right < left) continue
      const top = Math.max(0, Math.ceil(Math.min(y, p[b+1], p[c+1])))
      const bottom = Math.min(height-1, Math.floor(Math.max(y, p[b+1], p[c+1])))
      if (bottom < top) continue
      const bx = p[b]-x, by = p[b+1]-y, cx = p[c]-x, cy = p[c+1]-y
      const area = bx*cy - by*cx
      if (Math.abs(area) < 1e-6) continue
      const shirt = mesh.gloss[ids[t]] === 34
      for (let row = top; row <= bottom; row++) {
        for (let col = left; col <= right; col++) {
          const u = ((col-x)*cy - (row-y)*cx) / area
          const v = ((row-y)*bx - (col-x)*by) / area
          const s = 1-u-v
          if (s < -1e-6 || v < -1e-6 || u < -1e-6) continue
          const z = s*p[a+2] + u*p[b+2] + v*p[c+2]
          const index = row*width + col
          if (z <= depth[index]) continue
          depth[index] = z
          const i = 4*index
          let k = 0
          if (shirt) {
            const tx = Math.round(s*p[a+6] + u*p[b+6] + v*p[c+6])
            const ty = Math.round(s*p[a+7] + u*p[b+7] + v*p[c+7])
            if (tx >= 0 && tx < 256 && ty >= 0 && ty < 256) k = (ty*256+tx)*4
          }
          for (let ch = 0; ch < 3; ch++) {
            const j = ch+3
            const value = (s*p[a+j]+u*p[b+j]+v*p[c+j]) * print[k+ch] / 255
            const high = Math.max(0, value - 204)
            data[i+ch] = value - high + high/(1+.019*high)
          }
          data[i+3] = 255
        }
      }
    }
    ctx.putImageData(frame, 0, 0)
    if (ctx.isContextLost?.()) throw Error('graphics')
  }
}

// Reuse the venue geometry. Cache the room between changes instead of
// animating light shafts while the CPU is drawing the dancer.
export function backdrop(canvas) {
  const g = context(canvas)
  let last = -1
  return (round, time, fast, refresh) => {
    const level = venueIndex(round?.spins ?? 0)
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h || g.isContextLost?.()) throw Error('graphics')
    if (!refresh && last === level && canvas.width === w && canvas.height === h) return false
    canvas.width = w
    canvas.height = h
    const { data, n } = build(level, true)
    const aspect = Math.min(.68, w/h)
    const horizon = .606*h
    const base = g.createLinearGradient(0, 0, 0, h)
    base.addColorStop(0, '#101523')
    base.addColorStop(.59, level ? '#28223d' : '#5c5255')
    base.addColorStop(1, level ? '#17182a' : '#422b26')
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    const quads = Array.from({length:n/6}, (_, i) => 42*i)
    const z = i => data[i+2]+data[i+9]+data[i+16]+data[i+37]
    quads.sort((a,b) => z(b)-z(a))
    function face(i) {
      const kind = data[i+6]
      const light = kind === 1 ? 1.22 : 1/(1+.058*data[i+2])
      g.fillStyle = 'rgb(' + [3,4,5].map(j => Math.round(data[i+j]*light*255)).join(',') + ')'
      g.beginPath()
      if (kind === 6) {
        const d = data[i+2]+3
        const x = w*(.5+.75*(data[i]+data[i+14])/d)
        const y = h*(.5+(1.17-.75*(data[i+1]+data[i+15])*aspect)/d)
        const r = .75*(data[i+14]-data[i])/d
        g.ellipse(x,y,w*r,h*aspect*r,0,0,2*Math.PI)
      } else for (const j of [i,i+7,i+14,i+35]) {
        const d = data[j+2]+3
        g.lineTo(w*(.5+1.5*data[j]/d), h*(.5+(1.17-1.5*data[j+1]*aspect)/d))
      }
      g.closePath()
      g.fill()
    }
    for (const i of quads) face(i)
    g.save()
    g.globalAlpha = .17
    g.translate(0, horizon*2)
    g.scale(1,-1)
    g.drawImage(canvas, 0, 0, w, horizon, 0, 0, w, horizon)
    g.restore()
    const pool = g.createRadialGradient(w/2,.88*h,0,w/2,.88*h,.56*w)
    pool.addColorStop(0, palette[level]+'77')
    pool.addColorStop(1, palette[level]+'00')
    g.fillStyle = pool
    g.fillRect(0,horizon,w,h-horizon)
    g.strokeStyle = '#10061955'
    g.beginPath()
    for (let i=-5; i<=5; i++) {
      g.moveTo(w*(.5+i*.05),horizon)
      g.lineTo(w*(.5+i*.24),h)
    }
    g.stroke()
    g.globalAlpha = .09
    for (let i=(n+6)*7; i<data.length; i+=42) face(i)
    g.globalAlpha = 1
    last = level
    return true
  }
}
