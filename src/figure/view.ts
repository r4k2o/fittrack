// Draws an exercise in real time with WebGL2: the athlete, moved by his bones, the equipment
// from a few small solids, and in the large view the gym around them. Everything runs on the
// phone's graphics chip, so a movement costs less than a video.

import { athlete, glow, STRIDE, type Athlete } from './athlete'
import type { Scene, Shape, Vec } from './poses.js'
import { BODY_FS, BODY_VS, COPY_FS, DEPTH_BODY_VS, DEPTH_FS, DEPTH_GEAR_VS, FLOOR_FS, FLOOR_VS, GEAR_FS, GEAR_VS, LENS_FS, SCREEN_VS, TILES_FS, TILES_VS } from './shaders'
import { skeleton } from './skeleton'
import { FLOATS, KINDS, mesh, PARTS, placed, type Kind } from './solids'
import { add, cross, dot, mul, norm } from './vec.js'

/** Names of the trained muscles, which glow, and of those that help, which glow a little. */
export interface Muscles {
  main?: readonly string[]
  helping?: readonly string[]
}

/** Column-major matrix from an eye at `eye` that looks along -back; `persp` false is parallel. */
function camera(right: Vec, up: Vec, back: Vec, eye: Vec, sx: number, sy: number, near: number, far: number, persp: boolean): number[] {
  const t = [-dot(right, eye), -dot(up, eye), -dot(back, eye)]
  const zz = persp ? -(far + near) / (far - near) : -2 / (far - near)
  const zw = persp ? (-2 * far * near) / (far - near) : -(far + near) / (far - near)
  const col = (i: 0 | 1 | 2) => [right[i] * sx, up[i] * sy, back[i] * zz, persp ? -back[i] : 0]
  return [...col(0), ...col(1), ...col(2), t[0] * sx, t[1] * sy, t[2] * zz + zw, persp ? -t[2] : 1]
}

/** Metres from the camera to the figure: inside the gym, or far away for a calm picture. */
const NEAR = 4.3
const DIST = 7
const SHADOW = 2048
const rad = (d: number) => (d * Math.PI) / 180

/** A linked program that looks its uniforms up once. */
class Program {
  readonly id: WebGLProgram
  private places = new Map<string, WebGLUniformLocation | null>()
  private gl: WebGL2RenderingContext
  constructor(gl: WebGL2RenderingContext, vs: string, fs: string) {
    this.gl = gl
    this.id = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, source)
      gl.compileShader(s)
      gl.attachShader(this.id, s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) || 'The shader does not compile')
    }
    gl.linkProgram(this.id)
    if (!gl.getProgramParameter(this.id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.id) || 'The shaders do not fit together')
  }
  use(values: Record<string, number | number[] | Float32Array>) {
    const { gl } = this
    gl.useProgram(this.id)
    for (const [name, v] of Object.entries(values)) {
      if (!this.places.has(name)) this.places.set(name, gl.getUniformLocation(this.id, name))
      const at = this.places.get(name)!
      if (typeof v === 'number') gl.uniform1f(at, v)
      else if (v.length === 16) gl.uniformMatrix4fv(at, false, v)
      else if (v.length === 2) gl.uniform2fv(at, v)
      else if (v.length === 3) gl.uniform3fv(at, v)
      else gl.uniform4fv(at, v)
    }
  }
  /** Texture units are whole numbers. */
  units(names: Record<string, number>) {
    this.gl.useProgram(this.id)
    for (const [name, unit] of Object.entries(names)) this.gl.uniform1i(this.gl.getUniformLocation(this.id, name), unit)
  }
}

interface Solids {
  kind: Kind
  vao: WebGLVertexArrayObject
  buffer: WebGLBuffer
  indices: number
  many: number
}

export class FigureView {
  private gl: WebGL2RenderingContext
  private canvas: HTMLCanvasElement
  private scene!: (k: number) => Scene
  private man: Athlete
  private bones: (pose: Scene['body']) => Float32Array
  private room: boolean

  private body: Program
  private gear: Program
  private floor: Program
  private depthBody: Program
  private depthGear: Program
  private backdrop: { tiles: Program; lens: Program; copy: Program; solids: Solids[]; key: string; multi: WebGLFramebuffer; raw: WebGLFramebuffer; done: WebGLFramebuffer; colour: WebGLRenderbuffer; depth: WebGLRenderbuffer; rawTexture: WebGLTexture; doneTexture: WebGLTexture } | null = null

  private skin: WebGLVertexArrayObject
  private solids: Solids[]
  private quad: WebGLVertexArrayObject
  private shadow: WebGLFramebuffer
  /** Everything the movement touches, to frame the picture once for all of it. */
  private points: { p: Vec; r: number }[] = []
  /** Degrees the scene is normally seen from; the lights stand in the room, not at the camera. */
  private az = 0
  private reach = 0
  private heat: WebGLTexture

  /**
   * Loads the athlete and gets the canvas ready. `room` builds the gym around him; without it
   * he stands on whatever is behind the canvas.
   */
  static async open(canvas: HTMLCanvasElement, { room = false } = {}): Promise<FigureView> {
    const [man, gym] = await Promise.all([athlete(), room ? import('./gym') : null])
    return new FigureView(canvas, man, gym?.gym() ?? null)
  }

  private constructor(canvas: HTMLCanvasElement, man: Athlete, gym: Shape[] | null) {
    this.canvas = canvas
    this.man = man
    this.bones = skeleton(man)
    this.room = gym != null
    const gl = canvas.getContext('webgl2', { alpha: !this.room, antialias: true, premultipliedAlpha: true })
    if (!gl) throw new Error('WebGL2 is missing')
    this.gl = gl
    this.body = new Program(gl, BODY_VS, BODY_FS)
    this.gear = new Program(gl, GEAR_VS, GEAR_FS)
    this.floor = new Program(gl, FLOOR_VS, FLOOR_FS)
    this.depthBody = new Program(gl, DEPTH_BODY_VS, DEPTH_FS)
    this.depthGear = new Program(gl, DEPTH_GEAR_VS, DEPTH_FS)
    this.body.units({ depth: 0, skin: 1, relief: 2, heat: 3 })
    this.gear.units({ depth: 0 })
    this.floor.units({ depth: 0 })

    this.skin = this.upload(man)
    this.solids = this.build()
    this.quad = gl.createVertexArray()
    gl.bindVertexArray(this.quad)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    this.shadow = this.shadowMap()
    this.picture(1, man.skin, gl.SRGB8_ALPHA8)
    this.picture(2, man.relief, gl.RGBA8)
    this.heat = gl.createTexture()
    if (gym) this.furnish(gym)
  }

  /** Puts on an exercise: the scene at any point of its movement, and the muscles it trains. */
  show(scene: (k: number) => Scene, { main = [], helping = [] }: Muscles = {}) {
    const { gl, man } = this
    this.scene = scene
    this.az = scene(0).az ?? -50
    this.points = []
    this.reach = 0
    for (let i = 0; i <= 8; i++) this.touch(scene(i / 8))
    if (this.backdrop) this.backdrop.key = ''
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, this.heat)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, man.map.width, man.map.height, 0, gl.RED, gl.UNSIGNED_BYTE, glow(man, main, helping))
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }

  /** Notes how far the figure and its equipment reach. */
  private touch(scene: Scene) {
    const add1 = (p: Vec, r: number) => {
      this.points.push({ p, r })
      this.reach = Math.max(this.reach, Math.hypot(p[0], p[2]) + r)
    }
    const b = scene.body
    add1(add(add(b.hip, mul(b.u, 0.66)), mul(b.f, 0.03)), 0.12)
    add1(b.hip, 0.13)
    for (const h of b.hands) {
      add1(h.at, 0.05)
      add1(h.elbow, 0.05)
      add1(h.shoulder, 0.07)
    }
    for (const f of b.feet) {
      add1(f.knee, 0.07)
      add1(add(f.at, mul(f.toes, 0.15)), 0.05)
      add1(add(f.at, mul(f.toes, -0.05)), 0.06)
    }
    for (const s of scene.shapes) {
      if (s.loose) continue
      if (s.kind === 'box') {
        for (const u of [-1, 1]) for (const v of [-1, 1]) for (const w of [-1, 1]) add1(add(add(add(s.c!, mul(s.axes![0], u * s.size![0])), mul(s.axes![1], v * s.size![1])), mul(s.axes![2], w * s.size![2])), 0)
      } else {
        add1(s.a!, s.ra!)
        add1(s.b!, s.rb ?? s.ra!)
      }
    }
  }

  private upload(man: Athlete): WebGLVertexArrayObject {
    const { gl } = this
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, man.vertices, gl.STATIC_DRAW)
    const attribute = (i: number, size: number, type: number, normalized: boolean, at: number) => {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, type, normalized, STRIDE, at)
    }
    attribute(0, 3, gl.UNSIGNED_SHORT, true, 0)
    attribute(1, 1, gl.UNSIGNED_BYTE, true, 6)
    attribute(2, 1, gl.UNSIGNED_BYTE, false, 7)
    attribute(3, 3, gl.BYTE, true, 8)
    attribute(4, 2, gl.UNSIGNED_SHORT, true, 12)
    attribute(6, 4, gl.UNSIGNED_BYTE, true, 20)
    gl.enableVertexAttribArray(5)
    gl.vertexAttribIPointer(5, 4, gl.UNSIGNED_BYTE, STRIDE, 16)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, man.index, gl.STATIC_DRAW)
    return vao
  }

  /** One mesh per kind of solid, with room for its places. */
  private build(): Solids[] {
    const { gl } = this
    return KINDS.map((kind) => {
      const { data, index } = mesh(kind)
      const vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
      for (const [i, size, at] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]]) {
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, 28, at)
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW)
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      let at = 0
      PARTS.forEach((size, i) => {
        gl.enableVertexAttribArray(i + 3)
        gl.vertexAttribPointer(i + 3, size, gl.FLOAT, false, FLOATS * 4, at * 4)
        gl.vertexAttribDivisor(i + 3, 1)
        at += size
      })
      return { kind, vao, buffer, indices: index.length, many: 0 }
    })
  }
  private fill(solids: Solids[], shapes: Shape[], usage: number) {
    const { gl } = this
    const lists = placed(shapes)
    for (const s of solids) {
      const list = lists.get(s.kind)!
      s.many = list.length / FLOATS
      gl.bindBuffer(gl.ARRAY_BUFFER, s.buffer)
      gl.bufferData(gl.ARRAY_BUFFER, list, usage)
    }
  }
  private drawSolids(solids: Solids[], program: Program) {
    const { gl } = this
    for (const s of solids) {
      if (!s.many) continue
      program.use({ lathe: s.kind === 'plate' || s.kind === 'bell' ? 1 : 0 })
      gl.bindVertexArray(s.vao)
      gl.drawElementsInstanced(gl.TRIANGLES, s.indices, gl.UNSIGNED_SHORT, 0, s.many)
    }
  }

  private picture(unit: number, img: HTMLImageElement, format: number) {
    const { gl } = this
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, format, gl.RGBA, gl.UNSIGNED_BYTE, img)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE)
    const fine = gl.getExtension('EXT_texture_filter_anisotropic')
    if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 4)
  }

  private shadowMap(): WebGLFramebuffer {
    const { gl } = this
    gl.activeTexture(gl.TEXTURE0)
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR)
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE)
    const target = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return target
  }

  /** The gym, out of focus, drawn into a picture that stays until the camera moves. */
  private furnish(gym: Shape[]) {
    const { gl } = this
    const solids = this.build()
    this.fill(solids, gym, gl.STATIC_DRAW)
    const tiles = new Program(gl, TILES_VS, TILES_FS)
    const lens = new Program(gl, SCREEN_VS, LENS_FS)
    const copy = new Program(gl, SCREEN_VS, COPY_FS)
    tiles.units({ depth: 0 })
    lens.units({ picture: 4 })
    copy.units({ picture: 4 })
    this.backdrop = { tiles, lens, copy, solids, key: '', multi: gl.createFramebuffer(), raw: gl.createFramebuffer(), done: gl.createFramebuffer(), colour: gl.createRenderbuffer(), depth: gl.createRenderbuffer(), rawTexture: gl.createTexture(), doneTexture: gl.createTexture() }
  }

  private paintBackdrop(width: number, height: number, view: number[], lamps: Record<string, number | number[]>, key: string) {
    const { gl, backdrop: b } = this
    if (!b || b.key === key) return
    const w = Math.ceil(width * 0.75)
    const h = Math.ceil(height * 0.75)
    const size = `${w}x${h}`
    if (!b.key.startsWith(`${size} `)) {
      const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number)
      gl.bindRenderbuffer(gl.RENDERBUFFER, b.colour)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h)
      gl.bindRenderbuffer(gl.RENDERBUFFER, b.depth)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h)
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.multi)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, b.colour)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, b.depth)
      gl.activeTexture(gl.TEXTURE4)
      for (const [target, texture] of [[b.raw, b.rawTexture], [b.done, b.doneTexture]] as const) {
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR)
        for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE)
        gl.bindFramebuffer(gl.FRAMEBUFFER, target)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
      }
    }
    b.key = key
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.multi)
    gl.viewport(0, 0, w, h)
    gl.clearColor(0.02, 0.02, 0.024, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    this.gear.use({ ...lamps, view, room: 1, focus: NEAR })
    this.drawSolids(b.solids, this.gear)
    b.tiles.use({ ...lamps, view, focus: NEAR })
    gl.bindVertexArray(this.quad)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, b.multi)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.raw)
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)

    gl.disable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.done)
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, b.rawTexture)
    b.lens.use({ pixel: [1 / w, 1 / h], strength: h * 0.012 })
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /** Where the camera stands so that everything the movement touches is in the picture. */
  private frame(right: Vec, up: Vec, back: Vec, aspect: number, dist: number, crop: number | null | undefined) {
    let mid: Vec = [0, 0.7, 0]
    let zoom = 1
    const fill = this.room ? 0.86 : 0.9
    for (let n = 0; n < 4; n++) {
      let [x0, x1, y0, y1] = [9, -9, 9, -9]
      const [mx, my, mz] = [dot(mid, right), dot(mid, up), dot(mid, back)]
      for (const { p, r } of this.points) {
        const z = dist - (dot(p, back) - mz)
        const x = (dot(p, right) - mx) / z
        const y = (dot(p, up) - my) / z
        x0 = Math.min(x0, x - r / z)
        x1 = Math.max(x1, x + r / z)
        y0 = Math.min(y0, y - r / z)
        y1 = Math.max(y1, y + r / z)
      }
      if (crop != null) y0 = (crop * up[1] - my) / dist
      const span = Math.max((y1 - y0) * (crop == null ? 1 : 0.95), (x1 - x0) / aspect) / fill
      zoom = 2 / span
      mid = add(mid, add(mul(right, ((x0 + x1) / 2) * dist), mul(up, (crop == null ? (y0 + y1) / 2 : y0 + span / 2) * dist)))
    }
    return { mid, zoom }
  }

  /** The movement at `k`, seen from `az` degrees around and `el` degrees above. */
  draw(k: number, az: number, el: number, { crop }: { crop?: number | null } = {}) {
    const { gl, canvas, man } = this
    const scale = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.max(1, Math.round(canvas.clientWidth * scale))
    const height = Math.max(1, Math.round(canvas.clientHeight * scale))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }

    // ---- camera: in the gym it stands lower, so that the room can be seen
    const A = rad(az)
    const E = rad(this.room ? el * 0.62 : el)
    const back: Vec = [Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)]
    const right = norm(cross([0, 1, 0], back))
    const up = cross(back, right)
    const dist = this.room ? NEAR : DIST
    const { mid, zoom } = this.frame(right, up, back, width / height, dist, crop)
    const eye = add(mid, mul(back, dist))
    const view = camera(right, up, back, eye, (zoom * height) / width, zoom, this.room ? 0.6 : DIST - 3, this.room ? 16 : DIST + 4, true)

    // ---- lights
    const R = rad(this.az)
    const front: Vec = [Math.sin(R), 0, Math.cos(R)]
    const side: Vec = [Math.cos(R), 0, -Math.sin(R)]
    const from = (s: number, h: number, f: number) => norm(add(add(mul(side, s), [0, h, 0]), mul(front, f)))
    // the key light comes from the side the athlete shows to the camera
    const turned = ((this.az % 360) + 540) % 360 - 180
    const to = (Math.abs(turned) > 92 ? -1 : 1) * (turned < 0 ? 1 : -1)
    const sun = from(0.5 * to, 1.05, 0.85)
    const lamps = {
      eye,
      sun,
      rimA: from(0.95, 0.5, -0.8),
      rimB: from(-0.95, 0.35, -0.85),
      ...(this.room
        ? { sunColor: [1.95, 1.84, 1.7], rimColor: [0.9, 0.98, 1.1], sky: [0.34, 0.355, 0.38], ground: [0.13, 0.125, 0.12], exposure: 0.86 }
        : { sunColor: [2.0, 1.9, 1.78], rimColor: [0.85, 0.82, 1.1], sky: [0.4, 0.4, 0.46], ground: [0.2, 0.17, 0.25], exposure: 0.9 }),
    }
    const across = norm(cross([0, 1, 0], sun))
    const cover = Math.max(1.15, Math.min(1.9, this.reach + 0.15))
    const light = camera(across, cross(sun, across), sun, add([0, 0.75, 0], mul(sun, 4)), 1 / cover, 1 / cover, 0, 8, false)

    this.paintBackdrop(width, height, view, lamps, `${Math.ceil(width * 0.75)}x${Math.ceil(height * 0.75)} ${view.map((v) => v.toFixed(4)).join()}`)

    const scene = this.scene(k)
    this.fill(this.solids, scene.shapes, gl.DYNAMIC_DRAW)
    const bones = this.bones(scene.body)
    const skin = { bones, lo: man.lo, span: [0, 1, 2].map((i) => man.hi[i] - man.lo[i]) }
    const drawBody = () => {
      gl.bindVertexArray(this.skin)
      gl.drawElements(gl.TRIANGLES, man.triangles * 3, gl.UNSIGNED_SHORT, 0)
    }

    // ---- shadows
    gl.enable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.viewport(0, 0, SHADOW, SHADOW)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    this.depthBody.use({ ...skin, light })
    drawBody()
    this.depthGear.use({ light })
    this.drawSolids(this.solids, this.depthGear)

    // ---- picture
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, this.room ? 1 : 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (this.backdrop) {
      gl.disable(gl.DEPTH_TEST)
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, this.backdrop.doneTexture)
      this.backdrop.copy.use({})
      gl.bindVertexArray(this.quad)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.enable(gl.DEPTH_TEST)
    }
    const looks = this.room ? { cloth: [0.028, 0.03, 0.036], shoe: [0.05, 0.052, 0.058], sock: [0.5, 0.5, 0.52] } : { cloth: [0.035, 0.037, 0.045], shoe: [0.06, 0.062, 0.07], sock: [0.55, 0.55, 0.57] }
    this.body.use({ ...lamps, ...skin, ...looks, view, light, hot: [0.86, 0.06, 0.022] })
    drawBody()
    this.gear.use({ ...lamps, view, light, room: 0, focus: NEAR })
    this.drawSolids(this.solids, this.gear)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.floor.use({ ...lamps, view, light, disc: [0, scene.floor ?? 0, 0, cover * 1.05], shade: this.room ? [0.012, 0.012, 0.014, 0.72] : [0.05, 0.015, 0.2, 0.5] })
    gl.bindVertexArray(this.quad)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /** Gives the graphics memory back at once; iOS allows only a few contexts. */
  release() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
