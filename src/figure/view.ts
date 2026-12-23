// Draws the figure in real time with WebGL2: capsules, discs and rounded boxes as instances
// of three small meshes, lit like the pictures in public/exercises/, with one shadow map.
// Everything runs on the phone's graphics chip, so a movement costs less than a video.

import type { Scene, Shape, Vec } from './poses.js'
import { add, cross, dot, len, lerp, mul, norm, sub } from './vec.js'

type Kind = Shape['kind']
const KINDS: Kind[] = ['cone', 'rod', 'box']
/** Per shape: centre, three axes, half size, two radii, colour and shine. */
const FLOATS = 21

// One vertex shader for all three: a corner of the shape's core, pushed out along the normal.
const PLACE = `#version 300 es
layout(location=0) in vec3 corner; layout(location=1) in vec3 normal;
layout(location=2) in vec3 c; layout(location=3) in vec3 ax; layout(location=4) in vec3 ay; layout(location=5) in vec3 az;
layout(location=6) in vec3 halfSize; layout(location=7) in vec2 radii; layout(location=8) in vec4 paint;
vec3 place() {
  vec3 q = corner * halfSize + normal * mix(radii.x, radii.y, corner.y * 0.5 + 0.5);
  return c + ax * q.x + ay * q.y + az * q.z;
}`

const BODY_VS = `${PLACE}
uniform mat4 view, light;
out vec3 n; out vec3 p; out vec4 col; out vec4 s;
void main() {
  p = place();
  n = ax * normal.x + ay * normal.y + az * normal.z;
  col = paint;
  s = light * vec4(p, 1.0);
  gl_Position = view * vec4(p, 1.0);
}`

const SHADE = `
precision highp float; precision highp sampler2DShadow;
uniform sampler2DShadow depth;
const vec2 DISC[12] = vec2[12](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float lit(vec4 s, float blur, float bias) {
  vec3 q = s.xyz * 0.5 + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0;
  float sum = 0.0;
  for (int i = 0; i < 12; i++) sum += texture(depth, vec3(q.xy + DISC[i] * blur, q.z - bias));
  return sum / 12.0;
}`

const BODY_FS = `#version 300 es
${SHADE}
uniform vec3 sun, rim, back;
in vec3 n; in vec3 p; in vec4 col; in vec4 s;
out vec4 frag;
void main() {
  vec3 N = normalize(n);
  float sh = lit(s, 0.004, 0.004);
  float lam = max(0.0, dot(N, sun));
  float wrap = max(0.0, dot(N, sun) * 0.6 + 0.4);
  float sky = 0.5 + 0.5 * N.y;
  float spec = pow(max(0.0, dot(N, normalize(sun + back))), 38.0) * sh;
  float edge = pow(max(0.0, dot(N, rim)), 2.0) * pow(1.0 - max(0.0, dot(N, back)), 1.5);
  float key = 0.86 * (0.72 * lam * sh + 0.28 * wrap * (0.45 + 0.55 * sh));
  vec3 amb = vec3(0.27, 0.24, 0.36) + vec3(0.13, 0.14, 0.14) * sky;
  float ao = 0.62 + 0.38 * mix(sky, 1.0, sh);
  vec3 rgb = col.rgb * (key * 1.12 + amb * ao) + col.a * spec + edge * 0.35 * vec3(0.8, 0.72, 1.0) * (0.25 + col.rgb);
  frag = vec4(pow(clamp(rgb, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`

const DEPTH_VS = `${PLACE}
uniform mat4 light;
void main() { gl_Position = light * vec4(place(), 1.0); }`
const DEPTH_FS = `#version 300 es
precision mediump float;
void main() {}`

const FLOOR_VS = `#version 300 es
layout(location=0) in vec2 at;
uniform mat4 view, light; uniform vec4 disc;
out vec4 s; out vec2 q;
void main() {
  q = at;
  vec3 p = vec3(disc.x + at.x * disc.w, disc.y, disc.z + at.y * disc.w);
  s = light * vec4(p, 1.0);
  gl_Position = view * vec4(p, 1.0);
}`
const FLOOR_FS = `#version 300 es
${SHADE}
in vec4 s; in vec2 q; out vec4 frag;
void main() {
  float dark = 1.0 - 0.5 * lit(s, 0.007, 0.002) - 0.5 * lit(s, 0.022, 0.002);
  float a = 0.44 * dark * clamp((1.0 - length(q)) * 2.2, 0.0, 1.0);
  frag = vec4(vec3(0.05, 0.015, 0.2) * a, a);
}`

/** Vertices are corner and normal, six numbers each. */
function mesh(kind: Kind): { data: number[]; index: number[] } {
  const data: number[] = []
  const index: number[] = []
  const grid = (rows: { corner: (i: number) => Vec; normal: (i: number) => Vec }[], cols: number) => {
    const from = data.length / 6
    for (const r of rows) for (let i = 0; i <= cols; i++) data.push(...r.corner(i), ...r.normal(i))
    for (let j = 0; j + 1 < rows.length; j++)
      for (let i = 0; i < cols; i++) {
        const a = from + j * (cols + 1) + i
        const b = a + cols + 1
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
  }
  if (kind === 'box') {
    // a sphere cut into eight corners and pulled apart; each corner is a quarter of a turn
    const STEPS = 3
    const cols = 4 * (STEPS + 1)
    const col = (i: number) => {
      const c = i % cols
      const quarter = Math.floor(c / (STEPS + 1))
      const angle = ((quarter + (c % (STEPS + 1)) / STEPS) * Math.PI) / 2
      return { x: Math.cos(angle), z: Math.sin(angle), cx: quarter === 0 || quarter === 3 ? 1 : -1, cz: quarter < 2 ? 1 : -1 }
    }
    const rows = []
    for (const up of [-1, 1]) {
      const cap = { corner: (): Vec => [0, up, 0], normal: (): Vec => [0, up, 0] }
      const rings = Array.from({ length: STEPS + 1 }, (_, j) => {
        const e = ((up * j) / STEPS) * (Math.PI / 2)
        return { corner: (i: number): Vec => [col(i).cx, up, col(i).cz], normal: (i: number): Vec => [col(i).x * Math.cos(e), Math.sin(e), col(i).z * Math.cos(e)] }
      })
      rows.push(...(up < 0 ? [cap, ...rings.reverse()] : [...rings, cap]))
    }
    grid(rows, cols)
  } else {
    const cols = kind === 'cone' ? 20 : 32
    const dir = (i: number) => [Math.cos((i / cols) * 2 * Math.PI), Math.sin((i / cols) * 2 * Math.PI)]
    const rows = []
    for (const up of [-1, 1]) {
      const steps = kind === 'cone' ? 6 : 2
      const rings = Array.from({ length: steps + 1 }, (_, j) => {
        const e = ((up * j) / steps) * (Math.PI / 2)
        return { corner: (i: number): Vec => (kind === 'cone' ? [0, up, 0] : [dir(i)[0], up, dir(i)[1]]), normal: (i: number): Vec => [dir(i)[0] * Math.cos(e), Math.sin(e), dir(i)[1] * Math.cos(e)] }
      })
      const cap = { corner: (): Vec => [0, up, 0], normal: (): Vec => [0, up, 0] }
      const all = kind === 'rod' ? [...rings, cap] : rings
      rows.push(...(up < 0 ? all.reverse() : all))
    }
    grid(rows, cols)
  }
  return { data, index }
}

const colours = new Map<string, [number, number, number]>()
function linear(hex: string): [number, number, number] {
  let c = colours.get(hex)
  if (!c) {
    c = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number]
    colours.set(hex, c)
  }
  return c
}

function instance(s: Shape): number[] {
  const paint = [...linear(s.color), s.body ? 0.16 : 0.32]
  if (s.kind === 'box') {
    const [x, y, z] = s.size!
    const round = s.round ?? 0.03
    return [...s.c!, ...s.axes!.flat(), x - round, y - round, z - round, round, round, ...paint]
  }
  const a = s.a!
  const b = s.b!
  const axis = sub(b, a)
  const y = len(axis) < 1e-6 ? ([0, 1, 0] as Vec) : norm(axis)
  const x = norm(cross(Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], y))
  const z = cross(x, y)
  const half = len(axis) / 2
  const centre = lerp(a, b, 0.5)
  if (s.kind === 'rod') {
    const round = Math.min(0.012, s.ra! * 0.4)
    return [...centre, ...x, ...y, ...z, s.ra! - round, Math.max(0, half - round), s.ra! - round, round, round, ...paint]
  }
  // the muscle lies a little higher than the skin, so its colour stays whole
  const over = s.weight ? 0.01 : 0
  return [...centre, ...x, ...y, ...z, 0, half, 0, s.ra! + over, (s.rb ?? s.ra!) + over, ...paint]
}

/** Column-major matrix from an eye at `eye` that looks along -back; `persp` 0 is parallel. */
function camera(right: Vec, up: Vec, back: Vec, eye: Vec, sx: number, sy: number, near: number, far: number, persp: boolean): number[] {
  const t = [-dot(right, eye), -dot(up, eye), -dot(back, eye)]
  const zz = persp ? -(far + near) / (far - near) : -2 / (far - near)
  const zw = persp ? (-2 * far * near) / (far - near) : -(far + near) / (far - near)
  const col = (i: 0 | 1 | 2) => [right[i] * sx, up[i] * sy, back[i] * zz, persp ? -back[i] : 0]
  return [...col(0), ...col(1), ...col(2), t[0] * sx, t[1] * sy, t[2] * zz + zw, persp ? -t[2] : 1]
}

const DIST = 7
const SHADOW = 1024

export class FigureView {
  private gl: WebGL2RenderingContext
  private body: WebGLProgram
  private depth: WebGLProgram
  private ground: WebGLProgram
  private meshes: { kind: Kind; vao: WebGLVertexArrayObject; instances: WebGLBuffer; count: number }[] = []
  private floorVao: WebGLVertexArrayObject
  private shadow: WebGLFramebuffer
  /** Everything the movement touches, to frame the picture once for all of it. */
  private points: { p: Vec; r: number }[] = []
  private canvas: HTMLCanvasElement
  private scene: (k: number) => Scene

  constructor(canvas: HTMLCanvasElement, scene: (k: number) => Scene) {
    this.canvas = canvas
    this.scene = scene
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
    if (!gl) throw new Error('WebGL2 is missing')
    this.gl = gl
    this.body = this.program(BODY_VS, BODY_FS)
    this.depth = this.program(DEPTH_VS, DEPTH_FS)
    this.ground = this.program(FLOOR_VS, FLOOR_FS)

    for (const kind of KINDS) {
      const { data, index } = mesh(kind)
      const vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
      for (const i of [0, 1]) {
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12)
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW)
      const instances = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, instances)
      let at = 0
      ;[3, 3, 3, 3, 3, 2, 4].forEach((size, i) => {
        gl.enableVertexAttribArray(i + 2)
        gl.vertexAttribPointer(i + 2, size, gl.FLOAT, false, FLOATS * 4, at * 4)
        gl.vertexAttribDivisor(i + 2, 1)
        at += size
      })
      this.meshes.push({ kind, vao, instances, count: index.length })
    }

    this.floorVao = gl.createVertexArray()
    gl.bindVertexArray(this.floorVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE)
    this.shadow = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    for (let i = 0; i <= 8; i++)
      for (const s of scene(i / 8).shapes) {
        if (s.loose) continue
        if (s.kind === 'box') {
          for (const u of [-1, 1]) for (const v of [-1, 1]) for (const w of [-1, 1]) this.points.push({ p: add(add(add(s.c!, mul(s.axes![0], u * s.size![0])), mul(s.axes![1], v * s.size![1])), mul(s.axes![2], w * s.size![2])), r: 0 })
        } else this.points.push({ p: s.a!, r: s.ra! }, { p: s.b!, r: s.rb ?? s.ra! })
      }
  }

  private program(vs: string, fs: string): WebGLProgram {
    const { gl } = this
    const p = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, source)
      gl.compileShader(s)
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'The shader does not compile')
    return p
  }

  /** The movement at `k`, seen from `az` degrees around and `el` degrees above. */
  draw(k: number, az: number, el: number) {
    const { gl, canvas } = this
    const scale = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.max(1, Math.round(canvas.clientWidth * scale))
    const height = Math.max(1, Math.round(canvas.clientHeight * scale))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }

    const A = (az * Math.PI) / 180
    const E = (el * Math.PI) / 180
    const back: Vec = [Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)]
    const right = norm(cross([0, 1, 0], back))
    const up = cross(back, right)
    let [x0, x1, y0, y1, reach] = [9, -9, 9, -9, 0]
    for (const { p, r } of this.points) {
      const x = dot(p, right)
      const y = dot(p, up)
      x0 = Math.min(x0, x - r)
      x1 = Math.max(x1, x + r)
      y0 = Math.min(y0, y - r)
      y1 = Math.max(y1, y + r)
      reach = Math.max(reach, Math.hypot(p[0], p[2]) + r)
    }
    const span = Math.max(y1 - y0, ((x1 - x0) * height) / width) / 0.88
    const mid = add(mul(right, (x0 + x1) / 2), mul(up, (y0 + y1) / 2))
    const zoom = (2 * DIST) / span
    const view = camera(right, up, back, add(mid, mul(back, DIST)), (zoom * height) / width, zoom, DIST - 3, DIST + 4, true)

    const sun = norm(add(add(mul(right, -0.5), [0, 1.05, 0]), mul(back, 0.7)))
    const rim = norm(add(add(mul(right, 0.9), [0, 0.35, 0]), mul(back, -0.75)))
    const sx = norm(cross([0, 1, 0], sun))
    const cover = Math.max(1.15, reach + 0.25)
    const light = camera(sx, cross(sun, sx), sun, add([0, 0.7, 0], mul(sun, 4)), 1 / cover, 1 / cover, 0, 8, false)

    const scene = this.scene(k)
    for (const m of this.meshes) {
      const list = scene.shapes.filter((s) => s.kind === m.kind)
      gl.bindBuffer(gl.ARRAY_BUFFER, m.instances)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.flatMap(instance)), gl.DYNAMIC_DRAW)
    }
    const counts = new Map(KINDS.map((kind) => [kind, scene.shapes.filter((s) => s.kind === kind).length]))
    const all = () => {
      for (const m of this.meshes) {
        gl.bindVertexArray(m.vao)
        gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, counts.get(m.kind)!)
      }
    }
    const matrix = (p: WebGLProgram, name: string, m: number[]) => gl.uniformMatrix4fv(gl.getUniformLocation(p, name), false, m)
    const vector = (p: WebGLProgram, name: string, v: Vec) => gl.uniform3fv(gl.getUniformLocation(p, name), v)

    gl.enable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.viewport(0, 0, SHADOW, SHADOW)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.useProgram(this.depth)
    matrix(this.depth, 'light', light)
    all()

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(this.body)
    matrix(this.body, 'view', view)
    matrix(this.body, 'light', light)
    vector(this.body, 'sun', sun)
    vector(this.body, 'rim', rim)
    vector(this.body, 'back', back)
    all()

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(this.ground)
    matrix(this.ground, 'view', view)
    matrix(this.ground, 'light', light)
    gl.uniform4f(gl.getUniformLocation(this.ground, 'disc'), 0, scene.floor ?? 0, 0, cover * 1.05)
    gl.bindVertexArray(this.floorVao)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /** Gives the graphics memory back at once; iOS allows only a few contexts. */
  release() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
