import { pose } from './pose.js'
import { dancer } from './model.js'
const vertex = `#version 300 es
in vec3 position, normal, color;
in float gloss;
out float G;
uniform vec2 size;
uniform float base;
out vec3 N, C, P;
void main(){
  G=gloss; N=normal; C=color; P=position;
  gl_Position=vec4(position.x*size.x,base+(position.y-.145*position.z)*size.y,-(position.z+.145*position.y)/250.,1.);
}`
const fragment = `#version 300 es
precision highp float;
in vec3 N,C,P;
in float G;
out vec4 result;
void main(){
 vec3 n=normalize(N);
 if(dot(n,vec3(0,.145,1))<0.) n=-n;
 vec3 light=normalize(vec3(-.72,1,.46));
 float key=max(0.,dot(light,n));
 float rim=pow(max(0.,dot(n,normalize(vec3(.95,.25,-.45)))),2.);
 float weave=fract(dot(gl_FragCoord.xy,vec2(.38197,.61803)))*(1.-G);
 vec3 rgb=C*(vec3(.47,.51,.59)+vec3(.70,.66,.56)*key+.055*weave)
   +vec3(.32,.46,.52)*rim+(.035+.19*G)*pow(max(0.,dot(normalize(light+vec3(0,0,1)),n)),8.+28.*G);
 result=vec4(rgb*mix(.54,1.,smoothstep(0.,8.,P.y)),1.);
}`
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
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.enable(gl.DEPTH_TEST)
  const dynamic = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, dynamic)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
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
    gl.viewport(-parity, 0, canvas.width + 2 * parity, canvas.height)
    const pixels = Math.min(w / (home ? 186 : 226), h / (home ? 190 : 219))
    const p = pose(round, time, drag, home)
    const { vertices, indices, gloss } = model(p)
    if (!initialized) {
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, gloss, gl.STATIC_DRAW)
      const id = gl.getAttribLocation(program, 'gloss')
      gl.enableVertexAttribArray(id)
      gl.vertexAttribPointer(id, 1, gl.UNSIGNED_BYTE, true, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamic)
    }
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW)
    gl.uniform2f(
      size,
      (((2 * pixels) / w) * canvas.width) / (canvas.width + 2 * parity),
      (2 * pixels) / h,
    )
    gl.uniform1f(base, -0.76)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0)
    // WebGL can signal a failed draw without throwing or losing the context.
    // Read sticky errors at the two commit points, avoiding a sync on every frame.
    if (gl.isContextLost() || ((!initialized || finalFrame) && gl.getError() !== gl.NO_ERROR))
      throw Error('WebGL2')
    initialized = true
    const parts = [p.root, p.waist, ...p.limbs.flatMap((l) => [l.wrist, l.ankle])]
    parts.forEach(([x, y, z], i) => {
      const height = Math.max(0, y - (i === 0 ? 10 : i % 2 ? 9 : 3))
      const width = (i === 1 ? 130 : 26 + height * 0.89) * pixels
      const shadow = shadows[i].style
      shadow.opacity = i === 1 ? 0.38 : 1 / (1 + height * 0.1)
      shadow.transform = `translate(-50%,-50%) translate(${pixels * (x + height * 0.17)}px,${pixels * z * 0.145}px) scale(${width / 100},${(width / 100) * (1 + Math.min(0.6, height / 60))})`
    })
  }
}
