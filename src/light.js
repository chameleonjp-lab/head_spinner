// Window and camera use the same world coordinates (cm). Keep a fixed light
// volume so a change in spin speed cannot make the shadow slide across the floor.
const fromWindow = `
const vec3 sun = normalize(vec3(-1., .61, .24));
vec3 lightSpace(vec3 p) {
  vec3 across = normalize(cross(vec3(0.,1.,0.),sun));
  vec3 vertical = cross(sun,across);
  vec3 v = p - vec3(0.,74.,0.);
  return vec3(dot(v,across),dot(v,vertical),-dot(v,sun)) / vec3(128.,144.,220.);
}`
const mapVertex = `#version 300 es
layout(location=0) in vec3 position;
${fromWindow}
void main() {
  gl_Position = vec4(lightSpace(position), 1.);
}`
const mapFragment = `#version 300 es
precision highp float;
void main() {}`
const vertex = `#version 300 es
layout(location=0) in vec3 position;
in vec3 normal, color;
in float gloss;
in vec2 printUV;
out float G;
out vec2 uv;
uniform vec2 size;
uniform float base;
uniform bool floorPass, fast;
out vec3 N, C, P;
${fromWindow}
void main(){
  G=gloss; N=normal / max(length(normal), 0.00001); C=color; P=position;
  uv=printUV;
  if (floorPass) {
    P = fast ? position - sun * (position.y / sun.y) : vec3((gl_VertexID%2==0 ? -1. : 1.)*175.,0.,(gl_VertexID<2 ? -1. : 1.)*104.);
  }
  gl_Position=vec4(P.x*size.x,base+(P.y-.145*P.z)*size.y,-(P.z+.145*P.y)/250.,1.);
}`
const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2DShadow depth;
uniform sampler2D printMap;
uniform vec3 rim;
uniform bool floorPass, fast;
in vec3 N,C,P;
in float G;
in vec2 uv;
out vec4 result;
${fromWindow}
float lit(vec3 p, float radius) {
  vec3 s=lightSpace(p)*.5+.5;
  if (max(abs(s.x-.5),abs(s.y-.5))>.485) return 1.;
  vec2 d=vec2(radius/512.,0.);
  return .25 * (texture(depth,s+d.xyy) + texture(depth,s-d.xyy)
    + texture(depth,s+d.yxy) + texture(depth,s-d.yxy));
}
void main(){
  if (floorPass) {
    float fade = (1.-smoothstep(55.,102.,abs(P.z))) * (1.-smoothstep(69.,112.,abs(P.x)));
    float a=fast ? fade*.29 : (1.-lit(P,1.9))*fade*.45;
    result=vec4(vec3(.054,.041,.046)*a,a);
    return;
  }
  vec3 n=normalize(N+vec3(0.,0.,.00001));
  vec3 eye=normalize(vec3(0.,.145,1.));
  if(dot(n,eye)<0.) n=-n;
  float facing=clamp(dot(n,eye),0.,1.);
  float skin=step(.42,G)*(1.-step(.56,G));
  float shoe=step(.65,G);
  float denim=1.-step(.25,abs(G*255.-27.));
  float key=clamp((dot(n,sun)+.13)/1.13,0.,1.);
  float visibility=fast ? 1. : lit(P+sun*.42+n*.52,.85);
  float cool=max(0.,dot(n,normalize(vec3(1.,.24,-.43))));
  float edge=pow(1.-facing,3.);
  vec3 albedo=C;
  albedo*=mix(vec3(1.),texture(printMap,uv).rgb,1.-step(.25,abs(G*255.-34.)));
  vec3 bounce=mix(vec3(.47,.345,.26),vec3(.60,.69,.82),n.y*.5+.5);
  bounce+=vec3(.12,.10,.083)*facing + vec3(.16,.139,.11)*skin;
  vec3 radiance=bounce*(.83+.17*visibility)+vec3(.82,.672,.45)*key*visibility;
  float spec=pow(max(0.,dot(n,normalize(sun+eye))),mix(12.,32.,skin+shoe));
  vec3 rgb=albedo*radiance
    +vec3(1.,.82,.61)*visibility*(spec*(.028+.115*skin+.075*shoe)+edge*key*.36)
    +vec3(.60,.74,.86)*cool*cool*(.42+.36*edge);
  // Side light highlights brushed cotton most at grazing angles.
  rgb+=vec3(.105,.100,.085)*denim*pow(1.-facing,2.)*(.35+.65*key);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  rgb*=1.+grain*(.098-.056*skin-.047*shoe+.065*denim);
  rgb+=rim*edge*(.22+.48*cool);
  rgb*=mix(.45,1.,smoothstep(0.,8.,P.y));
  // Roll off highlights in the white cotton without clipping all three channels.
  vec3 high=max(vec3(0.),rgb-.8);
  result=vec4(min(rgb,vec3(.8))+high/(1.+high*4.8),1.);
}`

export function link(gl, vs, fs) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  return program
}

// Original two-colour HS chest print. Rasterize once. Mipmaps keep the design
// legible in motion without loading a font or sampling outside the cloth.
export function shirtLabel() {
  const label = document.createElement('canvas')
  label.width = label.height = 256
  const ctx = label.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 256, 256)
  ctx.setTransform(1, 0, -0.16, 1, 20, 0)
  ctx.fillStyle = '#252834'
  ctx.fill(new Path2D('M24 66H62V111H83V66H121V190H83V140H62V190H24Z'))
  ctx.fill(
    new Path2D(
      'M133 80L146 66H233V95H171V111H222L233 123V176L220 190H133V161H195V143H147L133 130Z',
    ),
  )
  ctx.fillStyle = '#d43e20'
  ctx.fillRect(24, 47, 209, 9)
  ctx.fillRect(24, 200, 145, 9)
  ctx.fillRect(177, 200, 56, 9)
  return label
}

function makePrint(gl) {
  const label = shirtLabel()
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, label)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
}

export function lighting(gl) {
  const program = link(gl, vertex, fragment)
  const shadow = link(gl, mapVertex, mapFragment)
  const depth = gl.createTexture()
  const target = gl.createFramebuffer()
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, depth)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, 512, 512)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('Shadow map')
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.activeTexture(gl.TEXTURE1)
  makePrint(gl)
  gl.useProgram(program)
  gl.uniform1i(gl.getUniformLocation(program, 'depth'), 0)
  gl.uniform1i(gl.getUniformLocation(program, 'printMap'), 1)
  const floorPass = gl.getUniformLocation(program, 'floorPass')
  const fast = gl.getUniformLocation(program, 'fast')
  return {
    program,
    draw(length, width, height, parity, full, coarse, shadowLength, direct, portrait) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, coarse)
      if (!direct) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target)
        gl.viewport(0, 0, 512, 512)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.useProgram(shadow)
        gl.drawElements(gl.TRIANGLES, shadowLength, gl.UNSIGNED_SHORT, 0)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      }
      gl.viewport(-parity, 0, width + 2 * parity, height)
      gl.useProgram(program)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform1i(fast, direct ? 1 : 0)
      gl.uniform1i(floorPass, 1)
      gl.depthMask(false)
      if (!portrait) {
        if (direct) gl.drawElements(gl.TRIANGLES, shadowLength, gl.UNSIGNED_SHORT, 0)
        else gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, full)
      gl.depthMask(true)
      gl.uniform1i(floorPass, 0)
      gl.drawElements(gl.TRIANGLES, length, gl.UNSIGNED_SHORT, 0)
    },
  }
}
