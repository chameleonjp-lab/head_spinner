// Compare the live WebGL renderer with a reference that uploads all nine
// floats per vertex on every draw. Same shader, resolution, pose and shadows.
const assert = require('node:assert/strict')
const engine = process.argv[2]
async function run() {
  const browser = await require('playwright')[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const page = await browser.newPage({ viewport: { width: 402, height: 650 } })
    const base = 'http://127.0.0.1:3000/'
    await page.route('**/*', r => {
      if (r.request().url() === base) return r.fulfill({ contentType: 'text/html', body: '<body></body>' })
      return r.request().url().startsWith(base) ? r.continue() : r.abort()
    })
    await page.goto(base)
    const results = await page.evaluate(async () => {
      const { stage } = await import('./src/stage.js')
      const { dancer } = await import('./src/model.js')
      const { pose } = await import('./src/pose.js')
      const { victoryPose } = await import('./src/choreography.js')
      const source = await (await fetch('assets/head.bin')).arrayBuffer()
      const make = async reference => {
        const canvas = document.createElement('canvas')
        canvas.style.cssText = 'display:block;width:320px;height:466px'
        document.body.appendChild(canvas)
        const paint = await stage(canvas)
        const gl = canvas.getContext('webgl2')
        if (!gl) throw Error('WebGL2 required for comparison')
        const original = gl.bufferData.bind(gl)
        let vertices, uploaded = 0
        gl.bufferData = (target, data, usage) => {
          if (usage !== gl.DYNAMIC_DRAW) return original(target, data, usage)
          uploaded += data.byteLength
          if (!reference) return original(target, data, usage)
          // Supply a freshly constructed, interleaved mesh to avoid using
          // the cached per-frame transforms or separate static color buffer.
          original(target, vertices, usage)
          const program = gl.getParameter(gl.CURRENT_PROGRAM)
          for (const [index, key] of ['position', 'normal', 'color'].entries()) {
            const id = gl.getAttribLocation(program, key)
            gl.vertexAttribPointer(id, 3, gl.FLOAT, false, 36, 12 * index)
          }
        }
        return (p, time, spins) => {
          uploaded = 0
          if (reference) vertices = dancer(source)(p).vertices
          paint({ spins }, time, 0, false, true, p)
          const pixels = new Uint8Array(canvas.width * canvas.height * 4)
          gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          if (gl.getError() !== gl.NO_ERROR) throw Error('Readback failed')
          return { pixels, uploaded, full: vertices?.byteLength }
        }
      }
      const current = await make(false), reference = await make(true)
      const rows = []
      for (let i = 0; i < 12; i++) {
        const t = i / 24
        const p = i === 0 ? pose(null, 0) : i === 11 ? victoryPose(17)
          : pose({ turns: .13 * i, speed: 5, direction: i % 2 ? -1 : 1, time: t }, t)
        const a = current(p, t, i * 50), b = reference(p, t, i * 50)
        let diff = 0, opaque = 0
        for (let j = 0; j < a.pixels.length; j++) {
          if (a.pixels[j] !== b.pixels[j]) diff++
          if (j % 4 === 3 && a.pixels[j] === 255) opaque++
        }
        rows.push([i, diff, opaque, a.uploaded, b.full])
      }
      return rows
    })
    console.log(engine, 'render stream [frame, changed bytes, opaque pixels, dynamic, interleaved]', results)
    assert.equal(results.length, 12)
    for (const [i, diff, opaque, bytes, full] of results) {
      assert.equal(diff, 0, 'pixel difference on frame ' + i)
      assert(opaque > 1000)
      assert(bytes > 0 && bytes * 3 === full * 2)
    }
  } finally { await browser.close() }
}
run()
