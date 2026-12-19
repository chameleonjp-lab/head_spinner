import { venue, palette, venueIndex } from './venue.js'
import { pose } from './pose.js'
import { dancer } from './model.js'
import { lighting } from './light.js'
async function loadModel() {
  const controller = new AbortController()
  let timer
  const request = async () => {
    const response = await fetch(new URL('../assets/head.bin', import.meta.url), {
      signal: controller.signal,
      cache: 'no-cache',
      priority: 'high',
    })
    if (!response.ok) throw Error(String(response.status))
    return response.arrayBuffer()
  }
  let bytes
  try {
    // Cover both response headers and a stalled body. Late bytes can
    // never get past this race, even on a browser ignoring abort().
    bytes = await Promise.race([
      request(),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort()
          reject(Error('timeout'))
        }, 8000)
      }),
    ])
  } catch (cause) {
    throw Error('network', { cause })
  } finally {
    clearTimeout(timer)
  }
  // FNV-1a of the shipped head.bin, including positions and colors.
  const hash = new Uint8Array(bytes).reduce((a, b) => Math.imul(a ^ b, 16777619), 2166136261)
  if (hash >>> 0 !== 424038383) throw Error('corrupt')
  return bytes
}
// Start alongside independent imports on the published path. Preserve the
// failure for stage() even if the request settles before the menu loads.
const modelBytes = loadModel().then(bytes => ({ bytes }), error => ({ error }))
export async function stage(canvas, portrait = false) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: false,
  })
  // Only change renderers during initialization. A lost context mid-round
  // must still invalidate that round before it can write a record.
  const background = canvas.parentElement?.querySelector('#venue')
  const roomGL = background && gl && venue(background)
  const needsRoom = background && !roomGL
  const software = !gl || needsRoom ? await import('./software.js') : null
  const render = gl ? gpuRenderer(gl, canvas, portrait) : software.rasterizer(canvas)
  const room = needsRoom ? software.backdrop(background) : roomGL
  const { bytes, error } = await modelBytes
  if (error) throw error
  const model = dancer(bytes, { splitColor: !!gl })
  const shadows = Array.from({ length: 6 }, () => {
    const el = document.createElement('i')
    canvas.before(el)
    return el
  })
  // On sustained slow frames, project the silhouette directly onto the floor
  // for the rest of this round. Keep detailed lighting on the menu and card.
  let lastTime = 0,
    slowFrames = 0,
    direct = false
  let initialized = false,
    parity = 0
  let refresh = false
  if (background) {
    // The game stops painting while hidden or sideways. Revalidate both
    // contexts on the next paint, even when the dimensions haven't changed.
    const invalidate = () => { refresh = true }
    document.addEventListener('visibilitychange', invalidate)
    window.addEventListener('pagehide', invalidate)
    window.addEventListener('resize', invalidate, true)
  }
  return (round, time, drag, home, finalFrame = false, still) => {
    const w = portrait || canvas.clientWidth,
      h = portrait || canvas.clientHeight,
      dpr = portrait ? 1 : gl ? Math.min(2, devicePixelRatio) : Math.min(1, 460 / w, 800 / h)
    if (gl?.isContextLost() || !w || !h) throw Error('WebGL2')
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    // WPE can retain a tiny native viewport after a screenshot even when VIEWPORT reads correctly.
    // Alternate symmetric overscan to invalidate it, compensating in the projection below.
    parity = 1 - parity
    let pixels = Math.min(w / (home ? 186 : 226), h / (home ? 197 : 219))
    const p = still ?? pose(round, time, drag, home)
    const mesh = model(p)
    const { vertices } = mesh
    let origin = -0.76
    if (portrait) {
      let x = 0, low = Infinity, high = -Infinity
      for (let i = 0; i < vertices.length; i += mesh.stride) {
        x = Math.max(x, Math.abs(vertices[i]))
        const y = vertices[i+1] - .145 * vertices[i+2]
        low = Math.min(low,y)
        high = Math.max(high,y)
      }
      pixels = Math.min(w*.47/x, h*.86/(high-low))
      origin = -.82 - 2*low*pixels/h
    }
    if (!round) {
      slowFrames = 0
      direct = false
      lastTime = 0
    } else if (!direct) {
      const elapsed = time - lastTime
      if (elapsed > 0 && elapsed < 0.2) {
        slowFrames = Math.max(0, slowFrames + (elapsed > 0.025 ? 1 : -1))
        direct = slowFrames >= 8
      }
      lastTime = time
    }
    const checkpoint = !initialized || refresh || finalFrame
    const roomChecked = room?.(round, time, direct, checkpoint)
    render(mesh, pixels, w, h, origin, parity, venueIndex(round?.spins ?? 0), direct, checkpoint || roomChecked)
    initialized = true
    refresh = false
    if (portrait) return canvas
    const parts = [p.root, p.waist, ...p.limbs.flatMap((l) => [l.wrist, l.ankle])]
    parts.forEach(([x, y, z], i) => {
      const height = Math.max(0, y - (i === 0 ? 10 : i % 2 ? 9 : 3))
      const width = (i === 1 ? 121 : 22 + height * 0.64) * pixels
      const shadow = shadows[i].style
      shadow.opacity = i === 1 ? 0.31 : 1 / (1 + height * 0.17)
      shadow.transform = `translate(-50%,-50%) translate(${pixels * (x + height * 0.17)}px,${pixels * z * 0.145}px) scale(${width / 100},${(width / 100) * (1 + Math.min(0.6, height / 60))})`
    })
    return direct || !gl
  }
}

function gpuRenderer(gl, canvas, portrait) {
  const { program, draw } = lighting(gl)
  const rim = gl.getUniformLocation(program, 'rim')
  gl.enable(gl.DEPTH_TEST)
  const dynamic = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, dynamic)
  const full = gl.createBuffer()
  const coarse = gl.createBuffer()
  for (const [i, key] of ['position', 'normal'].entries()) {
    const id = gl.getAttribLocation(program, key)
    gl.enableVertexAttribArray(id)
    gl.vertexAttribPointer(id, 3, gl.FLOAT, false, 24, i * 12)
  }
  const size = gl.getUniformLocation(program, 'size'),
    base = gl.getUniformLocation(program, 'base')
  let initialized = false
  return (mesh, pixels, w, h, origin, parity, level, direct, check) => {
    const { vertices, indices, gloss, printUV, shadowIndices } = mesh
    if (!initialized) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, coarse)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shadowIndices, gl.STATIC_DRAW)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, full)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, mesh.colors, gl.STATIC_DRAW)
      const color = gl.getAttribLocation(program, 'color')
      gl.enableVertexAttribArray(color)
      gl.vertexAttribPointer(color, 3, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, gloss, gl.STATIC_DRAW)
      const id = gl.getAttribLocation(program, 'gloss')
      gl.enableVertexAttribArray(id)
      gl.vertexAttribPointer(id, 1, gl.UNSIGNED_BYTE, true, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, printUV, gl.STATIC_DRAW)
      const uv = gl.getAttribLocation(program, 'printUV')
      gl.enableVertexAttribArray(uv)
      gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamic)
    }
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW)
    gl.uniform2f(
      size,
      (((2 * pixels) / w) * canvas.width) / (canvas.width + 2 * parity),
      (2 * pixels) / h,
    )
    gl.uniform1f(base, origin)
    gl.uniform3f(
      rim,
      ...[1, 3, 5].map((i) => (level ? parseInt(palette[level].slice(i, i + 2), 16) / 255 : 0)),
    )
    draw(
      indices.length,
      canvas.width,
      canvas.height,
      parity,
      full,
      coarse,
      shadowIndices.length,
      direct,
      portrait,
    )
    // WebGL can signal a failed draw without throwing or losing the context.
    // Include venue transitions, but avoid a GPU sync on ordinary animation frames.
    if (gl.isContextLost() || (check && gl.getError() !== gl.NO_ERROR))
      throw Error('WebGL2')
    initialized = true
  }
}
