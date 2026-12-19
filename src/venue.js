import { link } from './light.js'

export const palette = [
  '#ffbb78',
  '#ff6750',
  '#3acfff',
  '#a078ff',
  '#ff467f',
  '#23ebca',
  '#40baff',
  '#d987ff',
  '#ffbb31',
]
export const venueIndex = (spins) => Math.min(8, Math.floor(spins / 50))

// A perspective camera at z=-3. The dancer's head sits at (0,0,0).
// Material codes: 0 solid, 1 emitter, 2 floating foil, 3 moving shaft, 4 floor, 5 crowd, 6 Canvas disc.
const vertex = `#version 300 es
in vec3 position, color;
in float material;
uniform float time, mirror, aspect;
out vec3 C,P;
flat out float kind;
void main(){
  vec3 p=position;
  C=color; kind=material;
  if(kind==2.){
    p.y+=.15*sin(time*1.7+floor(p.z)*3.+sign(p.x));
    C*=.65+.5*cos(time*3.+p.x*4.+p.y);
  }
  if(kind==3.) {
    p.x+=sign(p.x)*(.34+.32*sin(time*1.9+p.z*3.))*(p.y-3.);
  }
  if(kind==5.) C*=.83+.17*sin(p.x*9.+time*4.);
  p.y*=mirror;
  P=p;
  float d=3.+p.z;
  gl_Position=vec4(3.*p.x, (3.*p.y*aspect-2.34), d-2., d);
}`
const fragment = `#version 300 es
precision highp float;
in vec3 C,P;
flat in float kind;
uniform float mirror,time;
uniform vec3 tint;
out vec4 result;
void main(){
  float fog=1./(1.+.058*max(P.z,0.));
  vec3 rgb=C*fog;
  float a=1.;
  if(kind==1.) rgb=C*1.22;
  if(kind==3.) {
    a=.23*smoothstep(0.,3.,P.y);
    rgb=C*1.5;
  }
  if(kind==4.){
    vec2 uv=P.xz*vec2(2.8,1.);
    uv.y+=.5*mod(floor(uv.x),2.);
    vec2 seam=abs(fract(uv)-.5);
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    float light=exp(-dot(P.xz,P.xz)*.64);
    rgb=C*(.78+.16*grain+.12*sin(floor(uv.x)*13.)+light);
    rgb+=tint*(.17*light+.14*pow(abs(sin(P.x*4.+.1*sin(time))),8.));
    rgb*=1.-.48*smoothstep(.485,.5,max(seam.x,seam.y));
    a=.76;
  }
  if(mirror<0.) rgb*=exp(.9*P.y);
  result=vec4(rgb,a);
}`

// Bake rigid fixtures into a single mesh per change of venue. Geometry is
// built back to front only for the translucent light volumes.
export function build(level, flat = false) {
  const solids = [],
    beams = [],
    floor = []
  const ink = '#121624',
    steel = '#505875',
    white = '#fffae9'
  const neon = palette[level],
    trim = level === 8 ? '#ffe196' : level >= 2 ? '#80eaff' : '#ffda95'
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  function face(a, b, c, d, color, kind = 0, shade = 1) {
    const out = kind === 3 ? beams : kind === 4 ? floor : solids
    const col = rgb(color).map((x) => x * shade)
    // Triangle fans have no fourth corner. Do not submit a second,
    // zero-area triangle. The CPU fallback still consumes quads.
    for (const p of d === a && !flat ? [a, b, c] : [a, b, c, a, c, d]) out.push(...p, ...col, kind)
  }
  function box(x, y, z, w, h, d, col, kind = 0) {
    if (flat) {
      const l = x-w/2, r = x+w/2, b = y-h/2, t = y+h/2, f = z-d/2
      face([l,b,f], [r,b,f], [r,t,f], [l,t,f], col, kind)
      return
    }
    const p = Array.from({ length: 8 }, (_, i) => [
      x + (i & 1 ? w : -w) / 2,
      y + (i & 2 ? h : -h) / 2,
      z + (i & 4 ? d : -d) / 2,
    ])
    for (const [a, b, c, e, s] of [
      [0, 1, 3, 2, 1],
      [0, 2, 6, 4, 0.74],
      [1, 3, 7, 5, 0.51],
      [2, 3, 7, 6, 1.32],
      [0, 1, 5, 4, 0.32],
    ])
      face(p[a], p[b], p[c], p[e], col, kind, s)
  }
  // Extruded struts run between two points on a vertical plane.
  function bar(x, y, X, Y, z, w, col, kind = 0) {
    const r = w / 2 / Math.hypot(X - x, Y - y),
      dx = (Y - y) * r,
      dy = (x - X) * r
    const a = [x + dx, y + dy, z],
      b = [X + dx, Y + dy, z],
      c = [X - dx, Y - dy, z],
      d = [x - dx, y - dy, z]
    face(a, b, c, d, col, kind)
    if (!flat) face(a, b, [b[0], b[1], z + w], [a[0], a[1], z + w], col, kind, 0.48)
  }
  function disc(x, y, z, r, col, kind = 0) {
    // Canvas draws a whole disc in one path instead of 24 triangles.
    if (flat) {
      face([x-r,y-r,z], [x+r,y-r,z], [x+r,y+r,z], [x-r,y+r,z], col, 6, kind === 1 ? 1.22 : .92)
      return
    }
    const hub = [x, y, z + 0.02]
    const at = (i) => [
      x + r * Math.cos((i * Math.PI) / 12),
      y + r * Math.sin((i * Math.PI) / 12),
      z,
    ]
    for (let i = 0; i < 24; i++)
      face(
        hub,
        at(i),
        at(i + 1),
        hub,
        col,
        kind,
        0.84 + 0.16 * Math.cos(i * 0.26),
      )
  }
  face([-9, 0, -1.9], [9, 0, -1.9], [9, 0, 10], [-9, 0, 10], level ? '#222640' : '#805039', 4)
  box(0, 2.5, 8, 10, 6, 0.1, level ? '#11132a' : '#414658')
  for (let i = -4; i <= 4; i++) {
    box(i, 2.4, 7.8, 0.065, 5, 0.2, steel)
    if (!level) {
      for (let j = 0; j < 4; j++)
        box(
          i + 0.5,
          1 + j * 0.78,
          7.8,
          0.87,
          0.69,
          0.06,
          ['#7892a5', '#96b5c7', '#d7d6c2', '#ffdc98'][j],
        )
    } else if (level >= 2) {
      box(i * 0.75, 0.2, 6, 0.62, 0.4, 0.4, steel)
      for (let j = 0; j < 12; j++) box(i * 0.75, 0.52 + j * 0.21, 6, 0.56, 0.13, 0.1, neon, 5)
    }
  }
  for (const s of [-1, 1]) {
    for (let z = 2; z <= 6; z += 2) {
      const x = s * (1 + z / 3) * 0.94
      box(x, 1.7, z, 0.21, 3.4, 0.42, level ? ink : '#655659')
      box(x, 1.7, z - 0.23, 0.046, 3.4, 0.03, level ? neon : trim, 1)
      box(0, 3.36, z, 2 * Math.abs(x), 0.16, 0.28, steel)
      if (level) {
        const a = s * (0.47 + z * 0.11)
        box(a, 3.12, z, 0.32, 0.35, 0.34, ink)
        disc(a, 3, z - 0.18, 0.124, trim, 1)
        if (level >= 2 || z === 2)
          face(
            [a - 0.08, 3, z],
            [a + 0.08, 3, z],
            [a + 0.94, 0, z],
            [a - 0.94, 0, z],
            z === 4 ? trim : neon,
            3,
          )
      }
    }
    if (level >= 3)
      for (let i = 0; i < 3; i++) {
        const z = 1.6 + i * 1.45,
          x = s * (1.32 + i * 0.17),
          y = 2.58 + i * 0.31
        for (const [w, col, k] of [
          [0.14, steel, 0],
          [0.044, i === 1 ? trim : neon, 1],
        ]) {
          const depth = z + 0.025 * (1 - k)
          bar(x, 0, x, y - 0.46, depth, w, col, k)
          bar(x, y - 0.46, x * 0.68, y, depth, w, col, k)
          bar(x * 0.68, y, 0, y, depth, w, col, k)
        }
      }
    if (level >= 4) {
      const x = s * 1.14
      for (const dx of [-0.105, 0.105]) box(x + dx, 1.44, 1, 0.04, 2.88, 0.1, steel)
      for (let i = 0; i < 12; i++) {
        const b = (i % 2 ? 1 : -1) * 0.105
        bar(x - b, i * 0.24, x + b, (i + 1) * 0.24, 0.94, 0.035, trim)
      }
    }
    if (level >= 1) {
      const n = level >= 4 ? 3 : 1
      for (let j = 0; j < n; j++) {
        const x = s * (n === 1 ? 1.24 : 1.11),
          y = 0.305 + 0.61 * j,
          z = n === 1 ? 1.6 : 1
        box(x, y, z, 0.48, 0.6, 0.48, ink)
        for (const [i, r] of [0.21, 0.19, 0.155, 0.085].entries())
          disc(
            x,
            y,
            z - 0.27 - 0.035 * i,
            r,
            [steel, '#050617', '#313344', neon][i],
            i === 3 ? 1 : 0,
          )
        box(x, y + 0.25, z - 0.25, 0.35, 0.022, 0.02, trim, 1)
      }
    }
  }
  if (level >= 5)
    for (let row = 0; row < 5; row++) {
      const z = 2.1 + 0.53 * row,
        y = 0.13 + 0.24 * row
      box(0, y / 2, z, 4.5, y, 0.46, ink)
      box(0, y, z - 0.25, 4.5, 0.024, 0.04, neon, 1)
      for (let i = -12; i <= 12; i++) {
        const x = i * 0.18 + (row % 2) * 0.09
        const h = y + 0.24 + 0.07 * Math.cos(i * 23 + row)
        box(x, h - 0.12, z, 0.15, 0.24, 0.13, '#252740')
        disc(x, h + 0.045, z - 0.04, 0.072, ink)
        bar(x, h - 0.04, x + 0.07, h + 0.12, z - 0.1, 0.018, i % 3 ? trim : neon, 5)
      }
    }
  if (level >= 6)
    for (let i = 0; i < 3; i++) {
      const z = 0.52 + i * 0.64,
        r = 1.06 + i * 0.106
      const point = (a) => [r * Math.cos(a), 1.13 + 1.29 * r * Math.sin(a)]
      for (let j = 0; j < 32; j++) {
        const a = (j * Math.PI) / 32
        bar(...point(a), ...point(a + 0.099), z, 0.083, ink)
        bar(...point(a), ...point(a + 0.089), z - 0.01, 0.052, i === 1 ? trim : neon, 1)
      }
    }
  if (level >= 7)
    for (let i = 0; i < 42; i++) {
      const x = (i % 2 ? 1 : -1) * (0.4 + 0.025 * (i % 31)),
        y = 0.42 + ((i * 37) % 101) / 45,
        z = (i % 4) + 0.38
      const a = [x, y + 0.14, z],
        b = [x + 0.09, y, z + 0.04],
        c = [x, y - 0.13, z],
        d = [x - 0.08, y, z + 0.06],
        p = [x, y, z - 0.07]
      face(a, b, c, p, trim, 2)
      face(a, p, c, d, neon, 2, 0.58)
    }
  if (level === 8) {
    for (let i = -12; i <= 12; i++) {
      const x = i * 0.13
      bar(x, 0.7, x * 1.7, 3.6, 1.56, 0.025, neon, 1)
    }
    for (const s of [-1, 1]) {
      const a = [0, 2.05, 0.25],
        b = [s * 0.32, 1.99, 0.25],
        c = [s * 0.43, 2.37, 0.25],
        d = [s * 0.17, 2.21, 0.25]
      face(a, b, c, d, '#ffa121', 1)
      face(a, d, [0, 2.54, 0.25], a, trim, 1)
      disc(c[0], c[1], 0.21, 0.052, white, 1)
      bar(0, 1.99, b[0], 1.93, 0.21, 0.048, trim, 1)
    }
    disc(0, 2.54, 0.21, 0.057, white, 1)
  }
  return {
    data: new Float32Array(solids.concat(floor, beams)),
    n: solids.length / 7,
    m: beams.length / 7,
  }
}

export function venue(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
  if (!gl) return null
  const program = link(gl, vertex, fragment)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  for (const [i, key] of ['position', 'color', 'material'].entries()) {
    const id = gl.getAttribLocation(program, key)
    gl.enableVertexAttribArray(id)
    gl.vertexAttribPointer(id, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12)
  }
  const loc = (key) => gl.getUniformLocation(program, key)
  const mirror = loc('mirror'),
    time = loc('time'),
    aspect = loc('aspect'),
    tint = loc('tint')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  gl.clearColor(0.041, 0.048, 0.086, 1)
  gl.enable(gl.DEPTH_TEST)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  let previous = -1,
    stamp = -1,
    n,
    m
  return (round, t, fast, refresh = false) => {
    const level = venueIndex(round?.spins ?? 0)
    const tick = level && !reduce.matches ? Math.floor(t * (fast ? 5 : 30)) : 0
    const scale = fast ? 0.7 : 1
    const w = Math.round(canvas.clientWidth * scale),
      h = Math.round(canvas.clientHeight * scale)
    if (gl.isContextLost() || !w || !h) throw Error('WebGL2')
    const resized = w !== canvas.width || h !== canvas.height
    // Refresh even a cached, motionless room on resume and before saving.
    const check = refresh || previous !== level || resized
    if (!check && stamp === tick) return false
    stamp = tick
    if (resized) {
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
    }
    if (previous !== level) {
      const mesh = build(level)
      n = mesh.n
      m = mesh.m
      gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW)
      const col = palette[level]
      gl.uniform3f(tint, ...[1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16) / 255))
      previous = level
    }
    gl.uniform1f(aspect, Math.min(0.68, w / h))
    gl.uniform1f(time, tick ? t : 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform1f(mirror, -1)
    gl.drawArrays(gl.TRIANGLES, 0, n)
    gl.uniform1f(mirror, 1)
    gl.drawArrays(gl.TRIANGLES, 0, n)
    gl.enable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLES, n, 6 + m)
    gl.disable(gl.BLEND)
    // The dancer uses a separate context and cannot observe these errors.
    if (gl.isContextLost() || (check && gl.getError() !== gl.NO_ERROR)) throw Error('WebGL2')
    return check
  }
}
