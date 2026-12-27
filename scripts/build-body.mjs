// Makes the athlete of the exercise pictures from MakeHuman's CC0 base mesh: body, muscles,
// clothes and bones go to src/figure/assets/. Only needed again when one of the files in
// scripts/body/ changes. Needs a copy of github.com/makehumancommunity/makehuman and
// Playwright with Chromium for the WebP encoding:
// node scripts/build-body.mjs /tmp/makehuman/makehuman/data

import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { zlibSync } from 'fflate'
import { eyes, hair, hairline, HEM, MATERIAL, shoe, shorts, SOLE, sock, WAIST } from './body/clothes.mjs'
import { add, athlete, BONES, clip, cross, dot, len, mul, norm, normals, part, sub } from './body/makehuman.mjs'
import { charts, muscleAt, NAMES } from './body/muscles.mjs'

const data = process.argv[2]
if (!data) throw new Error('Where is MakeHuman? node scripts/build-body.mjs <…/makehuman/data>')
const OUT = new URL('../src/figure/assets/', import.meta.url)
const SKIN = 1024
const MAP = 512

const man = athlete(data)
const body = part(man, 'body')
normals(body)
const { joints } = man
const ankle = joints['foot.L'][1]

// ---- Geometry: skin only where it shows ---------------------------------------------------------

const legs = clip(body, (p) => (p[1] > 0 ? 1 : p[1] - (ankle + 0.045)))
// the hands hang lower than the waistband, but well beside it
const upper = clip(legs, (p) => (Math.abs(p[0]) > 0.3 ? 1 : p[1] - (WAIST - 0.012)))
const lower = clip(clip(legs, (p) => (Math.abs(p[0]) < 0.3 ? HEM + 0.016 - p[1] : -1)), (p) => p[1] - (ankle + 0.045))
const face = clip(upper, (p) => (p[1] > 0.56 ? 0.02 - hairline(p) : 1))
const parts = [face, lower, shorts(body), hair(body), sock(body, joints), shoe('L', joints, BONES), shoe('R', joints, BONES), eyes(part(man, 'helper-l-eye')), eyes(part(man, 'helper-r-eye'))]

const verts = []
const tris = []
for (const m of parts) {
  const from = verts.length
  verts.push(...m.verts.map((q) => ({ mat: MATERIAL.skin, ...q })))
  tris.push(...m.tris.map((t) => t.map((i) => i + from)))
}
console.log(`${verts.length} corners, ${tris.length} triangles`)

/** Light that reaches each corner in the rest pose, for creases and folds only. */
function occlusion() {
  const box = (list) => list.reduce(([lo, hi], t) => t.reduce(([a, b], i) => [a.map((x, k) => Math.min(x, verts[i].p[k])), b.map((x, k) => Math.max(x, verts[i].p[k]))], [lo, hi]), [[9, 9, 9], [-9, -9, -9]])
  const grow = (list) => {
    const [lo, hi] = box(list)
    if (list.length <= 6) return { lo, hi, list }
    const axis = [0, 1, 2].sort((a, b) => hi[b] - lo[b] - hi[a] + lo[a])[0]
    const mid = (t) => t.reduce((s, i) => s + verts[i].p[axis], 0)
    const sorted = [...list].sort((a, b) => mid(a) - mid(b))
    return { lo, hi, kids: [grow(sorted.slice(0, sorted.length >> 1)), grow(sorted.slice(sorted.length >> 1))] }
  }
  const tree = grow(tris)
  const hit = (node, o, d, far) => {
    let a = 0
    let b = far
    for (let k = 0; k < 3; k++) {
      const t1 = (node.lo[k] - o[k]) / d[k]
      const t2 = (node.hi[k] - o[k]) / d[k]
      a = Math.max(a, Math.min(t1, t2))
      b = Math.min(b, Math.max(t1, t2))
    }
    if (a > b) return far
    if (node.kids) return Math.min(hit(node.kids[0], o, d, far), hit(node.kids[1], o, d, far))
    let best = far
    for (const t of node.list) {
      const [p, q, r] = t.map((i) => verts[i].p)
      const e1 = sub(q, p)
      const e2 = sub(r, p)
      const h = cross(d, e2)
      const det = dot(e1, h)
      if (Math.abs(det) < 1e-12) continue
      const s = sub(o, p)
      const u = dot(s, h) / det
      if (u < 0 || u > 1) continue
      const g = cross(s, e1)
      const v = dot(d, g) / det
      if (v < 0 || u + v > 1) continue
      const x = dot(e2, g) / det
      if (x > 1e-4 && x < best) best = x
    }
    return best
  }
  const RAYS = 48
  const FAR = 0.11
  const known = new Map()
  for (const q of verts) {
    const key = `${q.mat}${q.weld}`
    if (!known.has(key)) {
      const x = norm(cross(Math.abs(q.n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], q.n))
      const y = cross(q.n, x)
      const o = add(q.p, mul(q.n, 0.003))
      let open = 0
      for (let i = 0; i < RAYS; i++) {
        const r = Math.sqrt((i + 0.5) / RAYS)
        const a = i * 2.39996
        const d = add(add(mul(x, r * Math.cos(a)), mul(y, r * Math.sin(a))), mul(q.n, Math.sqrt(1 - r * r)))
        open += Math.min(1, hit(tree, o, norm(d), FAR) / FAR)
      }
      known.set(key, open / RAYS)
    }
    q.ao = known.get(key)
  }
}
occlusion()

const lo = [0, 1, 2].map((k) => Math.min(...verts.map((q) => q.p[k])))
const hi = [0, 1, 2].map((k) => Math.max(...verts.map((q) => q.p[k])))
const SIZE = 24
const table = new DataView(new ArrayBuffer(verts.length * SIZE))
verts.forEach((q, i) => {
  const at = i * SIZE
  q.p.forEach((x, k) => table.setUint16(at + k * 2, Math.round(((x - lo[k]) / (hi[k] - lo[k])) * 65535), true))
  table.setUint8(at + 6, Math.round(q.ao * 255))
  table.setUint8(at + 7, q.mat)
  q.n.forEach((x, k) => table.setInt8(at + 8 + k, Math.round(x * 127)))
  q.uv.forEach((x, k) => table.setUint16(at + 12 + k * 2, Math.round(Math.max(0, Math.min(1, k ? 1 - x : x)) * 65535), true))
  const w = [...q.w].filter(([, x]) => x > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const sum = w.reduce((s, [, x]) => s + x, 0)
  const bytes = w.map(([, x]) => Math.round((x / sum) * 255))
  bytes[0] += 255 - bytes.reduce((s, x) => s + x, 0)
  w.forEach(([b], k) => {
    table.setUint8(at + 16 + k, b)
    table.setUint8(at + 20 + k, bytes[k])
  })
})
// Neighbours in the list stand near each other on the body: packs smaller and draws faster.
const index = new Uint16Array(tris.flat())
const round = (p) => p.map((x) => Math.round(x * 1e5) / 1e5)
const head = Buffer.from(
  JSON.stringify({ corners: verts.length, triangles: tris.length, lo: round(lo), hi: round(hi), bones: BONES, joints: Object.fromEntries(Object.entries(joints).map(([b, p]) => [b, round(p)])), tips: Object.fromEntries(Object.entries(man.tips).map(([b, p]) => [b, round(p)])), muscles: NAMES, sole: SOLE }),
)
const pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32)
const size = Buffer.alloc(4)
size.writeUInt32LE(head.length + pad.length)
const packed = zlibSync(Buffer.concat([size, head, pad, Buffer.from(table.buffer), Buffer.from(index.buffer)]), { level: 9 })

// ---- Pictures on the skin: colour, relief and muscles ------------------------------------------------

const all = charts(joints)
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
const noise = ([x, y, z], f) => {
  const [a, b, c] = [x * f, y * f, z * f]
  const [i, j, k] = [a, b, c].map(Math.floor)
  const [u, v, w] = [a - i, b - j, c - k].map((t) => t * t * (3 - 2 * t))
  let sum = 0
  for (const [di, dj, dk] of [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]) sum += hash(i + di, j + dj, k + dk) * (di ? u : 1 - u) * (dj ? v : 1 - v) * (dk ? w : 1 - w)
  return sum
}
const near = (p, q, r) => Math.exp(-((len(sub(p, q)) / r) ** 2))
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)

const MID = [201, 150, 119]
const RED = [188, 116, 92]
const DARK = [128, 80, 60]
const SCALP = [38, 30, 27]
function colour(p, n, lift) {
  const q = [Math.abs(p[0]), p[1], p[2]]
  let c = mix(MID, RED, 0.32 * noise(p, 14) + 0.2 * noise(p, 45) - 0.1)
  c = mul(c, 0.955 + 0.07 * noise(p, 5) + 0.03 * noise(p, 160))
  // redder where the blood is near: elbows, knees, hands, ears, nose, cheeks
  const flush = 0.4 * near(q, joints['lowerarm01.L'], 0.05) + 0.3 * near(q, joints['lowerleg01.L'], 0.06) + 0.4 * near(q, joints['finger3-1.L'], 0.06) + 0.45 * near(q, [0.074, 0.622, 0.03], 0.03) + 0.35 * near(q, [0, 0.602, 0.155], 0.018) + 0.25 * near(q, [0.036, 0.595, 0.118], 0.022)
  c = mix(c, RED, Math.min(0.7, flush))
  // creases between the muscles
  c = mix(c, DARK, 0.17 * (1 - smooth(0, 0.0035, lift)) * (p[1] < 0.5 ? 1 : 0.2))
  // nipples and navel
  c = mix(c, [142, 84, 70], 0.8 * (1 - smooth(0.009, 0.0125, Math.hypot(q[0] - 0.088, q[1] - 0.3))) * (p[2] > 0.05 ? 1 : 0))
  c = mix(c, DARK, 0.6 * near(q, [0, 0.11, 0.118], 0.009))
  if (p[1] > 0.52 && p[2] > 0.02) {
    const [x, y] = q
    // brows, lids, lips and the shadow of a beard
    const brow = 0.6455 + 0.0065 * smooth(0.012, 0.034, x) - 0.009 * smooth(0.036, 0.056, x)
    const thick = 0.0042 * (1 - 0.6 * smooth(0.03, 0.056, x))
    c = mix(c, SCALP, 0.9 * smooth(0.01, 0.0145, x) * (1 - smooth(0.05, 0.056, x)) * (1 - smooth(thick * 0.7, thick * 1.25, Math.abs(y - brow))))
    c = mix(c, DARK, 0.5 * Math.exp(-(((x - 0.0275) / 0.018) ** 2) - ((y - 0.6335) / 0.006) ** 2))
    const lip = Math.max(0, 1 - (x / 0.0245) ** 2)
    c = mix(c, [158, 88, 78], 0.75 * smooth(0, 0.25, lip) * (1 - smooth(0.0065 * lip + 0.001, 0.0065 * lip + 0.0035, Math.abs(y - 0.563))))
    const beard = smooth(0.572, 0.556, y - 0.35 * Math.max(0, x - 0.028)) * smooth(0.498, 0.525, y) + 0.8 * Math.exp(-(((y - 0.5765) / 0.0045) ** 2)) * (1 - smooth(0.02, 0.028, x))
    c = mix(c, [120, 92, 80], 0.34 * Math.min(1, beard) * (1 - 0.8 * smooth(0, 0.3, lip) * (Math.abs(y - 0.563) < 0.008 ? 1 : 0)))
  }
  if (p[1] > 0.56) c = mix(c, SCALP, 0.92 * smooth(-0.006, 0.006, hairline(p) + 0.004 * (noise(p, 220) - 0.5)))
  return c
}

/** Paints every pixel the body covers in the picture; returns what was painted, for the seams. */
function paint(size, texel) {
  const done = new Uint8Array(size * size)
  for (const t of body.tris) {
    const q = t.map((i) => body.verts[i])
    const [a, b, c] = q.map(({ uv }) => [uv[0] * size - 0.5, (1 - uv[1]) * size - 0.5])
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (Math.abs(area) < 1e-9) continue
    // along the picture's x and y on the skin
    const du = [1, 2].map((k) => q[k].uv[0] - q[0].uv[0])
    const dv = [1, 2].map((k) => q[k].uv[1] - q[0].uv[1])
    const e = [1, 2].map((k) => sub(q[k].p, q[0].p))
    const det = du[0] * dv[1] - du[1] * dv[0]
    const T = mul(sub(mul(e[0], dv[1]), mul(e[1], dv[0])), 1 / det)
    const flip = Math.sign(det)
    const [x0, x1] = [0, 1].map((k) => (k ? Math.ceil(Math.max(a[0], b[0], c[0])) : Math.floor(Math.min(a[0], b[0], c[0]))))
    const [y0, y1] = [0, 1].map((k) => (k ? Math.ceil(Math.max(a[1], b[1], c[1])) : Math.floor(Math.min(a[1], b[1], c[1]))))
    for (let y = Math.max(0, y0); y <= Math.min(size - 1, y1); y++)
      for (let x = Math.max(0, x0); x <= Math.min(size - 1, x1); x++) {
        const v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area
        const w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area
        const u = 1 - v - w
        if (Math.min(u, v, w) < -1e-6) continue
        const at = (k) => add(add(mul(q[0][k], u), mul(q[1][k], v)), mul(q[2][k], w))
        const n = norm(at('n'))
        const tx = norm(sub(T, mul(n, dot(T, n))))
        texel(y * size + x, at('p'), n, tx, mul(cross(n, tx), flip))
        done[y * size + x] = 1
      }
  }
  return done
}
/** Lets the colours run over the edges of the pieces, so no seam shows. */
function bleed(done, size, planes, rounds = 6) {
  for (let r = 0; r < rounds; r++) {
    const fresh = []
    for (let i = 0; i < size * size; i++) {
      if (done[i]) continue
      const from = [i - 1, i + 1, i - size, i + size].find((j) => j >= 0 && j < size * size && done[j] === 1)
      if (from !== undefined) fresh.push([i, from])
    }
    for (const [i, from] of fresh) {
      for (const p of planes) p[i] = p[from]
      done[i] = 1
    }
  }
}

/** Softens the ridges; `known` marks the pixels that belong to the body. */
function soften(plane, size, known, sigma) {
  const reach = Math.ceil(sigma * 2.5)
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)))
  let from = plane
  for (const step of [1, size]) {
    const to = new Float32Array(plane.length)
    for (let i = 0; i < plane.length; i++) {
      let sum = 0
      let total = 0
      for (let k = -reach; k <= reach; k++) {
        const j = i + k * step
        if (j < 0 || j >= plane.length || !known[j]) continue
        sum += from[j] * weights[k + reach]
        total += weights[k + reach]
      }
      to[i] = total ? sum / total : 128
    }
    from = to
  }
  plane.set(from)
}

const height = (p, n) => muscleAt(all, p, n).lift
const rgb = [0, 1, 2].map((k) => new Float32Array(SKIN * SKIN).fill(MID[k]))
const slope = [0, 1].map(() => new Float32Array(SKIN * SKIN).fill(128))
const STEP = 0.0022
const painted = paint(SKIN, (i, p, n, tx, ty) => {
  const at = (d, k) => height(add(p, mul(d, k)), n)
  const c = colour(p, n, height(p, n))
  c.forEach((x, k) => (rgb[k][i] = x))
  ;[tx, ty].forEach((d, k) => {
    const rise = (at(d, STEP) - at(d, -STEP)) / (2 * STEP)
    // a cliff is no muscle but the border between two charts
    slope[k][i] = 128 + 127 * (Math.abs(rise) > 0.62 ? 0 : Math.max(-1, Math.min(1, rise * 1.15)))
  })
})
for (const s of slope) soften(s, SKIN, painted, 2.6)
bleed(painted, SKIN, [...rgb, ...slope])
const ids = [0, 1].map(() => new Float32Array(MAP * MAP))
bleed(
  paint(MAP, (i, p, n) => {
    const m = muscleAt(all, p, n)
    ids[0][i] = m.id * 10
    ids[1][i] = Math.min(255, (m.depth / 0.025) * 255)
  }),
  MAP,
  ids,
)

const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch()
const page = await browser.newPage()
const webp = async (width, height, pixel, quality) => {
  const bytes = Buffer.alloc(width * height * 4, 255)
  for (let i = 0; i < width * height; i++) pixel(i).forEach((x, k) => (bytes[i * 4 + k] = Math.max(0, Math.min(255, Math.round(x)))))
  const url = await page.evaluate(
    ([b64, w, h, q]) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      c.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(atob(b64), (ch) => ch.charCodeAt(0)), w, h), 0, 0)
      return c.toDataURL('image/webp', q)
    },
    [bytes.toString('base64'), width, height, quality],
  )
  return Buffer.from(url.split(',')[1], 'base64')
}
mkdirSync(OUT, { recursive: true })
const files = {
  'body.bin': packed,
  'skin.webp': await webp(SKIN, SKIN, (i) => rgb.map((c) => c[i]), 0.86),
  // both slopes side by side in grey, which WebP keeps sharper than colour
  'relief.webp': await webp(SKIN * 2, SKIN, (i) => {
    const x = i % (SKIN * 2)
    const g = slope[x < SKIN ? 0 : 1][Math.floor(i / (SKIN * 2)) * SKIN + (x % SKIN)]
    return [g, g, g]
  }, 0.9),
  // quality 1 is lossless: these are numbers, not colours
  'muscles.webp': await webp(MAP, MAP, (i) => [ids[0][i], ids[1][i], 0], 1),
}
await browser.close()
for (const [name, bytes] of Object.entries(files)) {
  writeFileSync(new URL(name, OUT), bytes)
  console.log(name, `${Math.round(bytes.length / 1024)} kB`)
}
