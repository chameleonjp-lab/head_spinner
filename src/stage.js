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
  return dancer(bytes)
}
export async function stage(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: false,
  })
  if (!gl) throw Error('unsupported')
  const model = await loadModel()
  const background = canvas.parentElement.querySelector('#venue')
  const room = background ? venue(background) : null
  const { program, draw } = lighting(gl)
  const rim = gl.getUniformLocation(program, 'rim')
  gl.enable(gl.DEPTH_TEST)
  const dynamic = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, dynamic)
  const full = gl.createBuffer()
  const coarse = gl.createBuffer()
  for (const [i, key] of ['position', 'normal', 'color'].entries()) {
    const id = gl.getAttribLocation(program, key)
    gl.enableVertexAttribArray(id)
    gl.vertexAttribPointer(id, 3, gl.FLOAT, false, 36, i * 12)
  }
  const size = gl.getUniformLocation(program, 'size'),
    base = gl.getUniformLocation(program, 'base')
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
  return (round, time, drag, home, finalFrame = false) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, devicePixelRatio)
    if (gl.isContextLost() || !w || !h) throw Error('WebGL2')
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    // WPE can retain a tiny native viewport after a screenshot even when VIEWPORT reads correctly.
    // Alternate symmetric overscan to invalidate it, compensating in the projection below.
    parity = 1 - parity
    const pixels = Math.min(w / (home ? 186 : 226), h / (home ? 197 : 219))
    const p = pose(round, time, drag, home)
    const { vertices, indices, gloss, printUV, shadowIndices } = model(p)
    if (!initialized) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, coarse)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shadowIndices, gl.STATIC_DRAW)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, full)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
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
    gl.uniform1f(base, -0.76)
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
    room?.(round, time, direct)
    const level = venueIndex(round?.spins ?? 0)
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
    )
    // WebGL can signal a failed draw without throwing or losing the context.
    // Read sticky errors at the two commit points, avoiding a sync on every frame.
    if (gl.isContextLost() || ((!initialized || finalFrame) && gl.getError() !== gl.NO_ERROR))
      throw Error('WebGL2')
    initialized = true
    const parts = [p.root, p.waist, ...p.limbs.flatMap((l) => [l.wrist, l.ankle])]
    parts.forEach(([x, y, z], i) => {
      const height = Math.max(0, y - (i === 0 ? 10 : i % 2 ? 9 : 3))
      const width = (i === 1 ? 121 : 22 + height * 0.64) * pixels
      const shadow = shadows[i].style
      shadow.opacity = i === 1 ? 0.31 : 1 / (1 + height * 0.17)
      shadow.transform = `translate(-50%,-50%) translate(${pixels * (x + height * 0.17)}px,${pixels * z * 0.145}px) scale(${width / 100},${(width / 100) * (1 + Math.min(0.6, height / 60))})`
    })
    return direct
  }
}
