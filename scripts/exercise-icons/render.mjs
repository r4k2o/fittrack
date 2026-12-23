// A small ray marcher for soft clay figures. Shapes are signed distance functions: parts of
// the body melt into each other, equipment keeps hard edges. The floor only catches the
// shadow, so an icon is transparent and sits on any tile.

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a) => Math.hypot(a[0], a[1], a[2])
export const norm = (a) => mul(a, 1 / (len(a) || 1))
export const lerp = (a, b, t) => add(a, mul(sub(b, a), t))

const hex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2)

/** Distance functions; each shape carries a bounding sphere so rays skip what they miss. */
const SHAPES = {
  // a capsule whose radius runs from ra to rb
  cone(s) {
    const { a, b, ra, rb } = s
    const ba = sub(b, a)
    const l2 = dot(ba, ba) || 1e-9
    s.c = lerp(a, b, 0.5)
    s.r = Math.sqrt(l2) / 2 + Math.max(ra, rb)
    return (x, y, z) => {
      const px = x - a[0]
      const py = y - a[1]
      const pz = z - a[2]
      let h = (px * ba[0] + py * ba[1] + pz * ba[2]) / l2
      h = h < 0 ? 0 : h > 1 ? 1 : h
      const dx = px - ba[0] * h
      const dy = py - ba[1] * h
      const dz = pz - ba[2] * h
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h)
    }
  },
  // a disc or rod with flat ends, slightly rounded
  rod(s) {
    const { a, b, ra } = s
    const round = Math.min(0.012, ra * 0.4)
    const c = lerp(a, b, 0.5)
    const w = norm(sub(b, a))
    const h = len(sub(b, a)) / 2 - round
    const r = ra - round
    s.c = c
    s.r = Math.hypot(h + round, ra)
    return (x, y, z) => {
      const px = x - c[0]
      const py = y - c[1]
      const pz = z - c[2]
      const t = px * w[0] + py * w[1] + pz * w[2]
      const q = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - t * t)) - r
      const e = Math.abs(t) - h
      return Math.min(Math.max(q, e), 0) + Math.hypot(Math.max(q, 0), Math.max(e, 0)) - round
    }
  },
  // a rounded box with its own axes
  box(s) {
    const { c, size } = s
    const [ux, uy, uz] = s.axes
    const round = s.round ?? 0.03
    const hx = size[0] - round
    const hy = size[1] - round
    const hz = size[2] - round
    s.r = len(size)
    return (x, y, z) => {
      const px = x - c[0]
      const py = y - c[1]
      const pz = z - c[2]
      const qx = Math.abs(px * ux[0] + py * ux[1] + pz * ux[2]) - hx
      const qy = Math.abs(px * uy[0] + py * uy[1] + pz * uy[2]) - hy
      const qz = Math.abs(px * uz[0] + py * uz[1] + pz * uz[2]) - hz
      return Math.min(Math.max(qx, qy, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) - round
    }
  },
}

const SOFT = 0.03

/** Shapes in, square RGBA pixels out (straight alpha). */
export function render({ shapes, az = -50, el = 14, fill = 0.9, floor = 0, crop = null }, size, ss = 2) {
  const items = shapes.map((shape) => {
    const s = { ...shape, rgb: hex(shape.color) }
    s.d = SHAPES[s.kind](s)
    return s
  })

  // Camera: from the front left by default, a long lens, framed around everything that counts.
  const A = (az * Math.PI) / 180
  const E = (el * Math.PI) / 180
  const back = [Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)]
  const right = norm(cross([0, 1, 0], back))
  const up = cross(back, right)
  let [x0, x1, y0, y1] = [9, -9, 9, -9]
  for (const s of items) {
    if (s.loose) continue
    const cx = dot(s.c, right)
    const cy = dot(s.c, up)
    // Long thin shapes: use their ends rather than the bounding sphere.
    const pts = s.a ? [[s.a, s.ra], [s.b, s.rb ?? s.ra]] : null
    if (pts)
      for (const [p, r] of pts) {
        x0 = Math.min(x0, dot(p, right) - r)
        x1 = Math.max(x1, dot(p, right) + r)
        y0 = Math.min(y0, dot(p, up) - r)
        y1 = Math.max(y1, dot(p, up) + r)
      }
    else {
      const ex = s.axes.reduce((n, ax, i) => n + Math.abs(dot(ax, right)) * s.size[i], 0)
      const ey = s.axes.reduce((n, ax, i) => n + Math.abs(dot(ax, up)) * s.size[i], 0)
      x0 = Math.min(x0, cx - ex)
      x1 = Math.max(x1, cx + ex)
      y0 = Math.min(y0, cy - ey)
      y1 = Math.max(y1, cy + ey)
    }
  }
  // A close-up: the picture ends at this height, flush with the lower edge of the tile.
  if (crop != null) y0 = crop * up[1]
  const span = Math.max(x1 - x0, crop == null ? y1 - y0 : (y1 - y0) * 0.95) / fill
  const mid = add(mul(right, (x0 + x1) / 2), mul(up, crop == null ? (y0 + y1) / 2 : y0 + span / 2))
  const dist = 7

  const light = norm(add(add(mul(right, -0.5), [0, 1.05, 0]), mul(back, 0.7)))
  const rim = norm(add(add(mul(right, 0.9), [0, 0.35, 0]), mul(back, -0.75)))

  const near = (o, d, tmax, pad) => {
    const out = []
    for (const s of items) {
      const px = s.c[0] - o[0]
      const py = s.c[1] - o[1]
      const pz = s.c[2] - o[2]
      const t = px * d[0] + py * d[1] + pz * d[2]
      const R = s.r + pad
      const m = px * px + py * py + pz * pz - t * t
      if (m < R * R && t > -R && t < tmax + R) out.push(s)
    }
    return out
  }
  const map = (list, x, y, z) => {
    let soft = 9
    let hard = 9
    for (const s of list) {
      const d = s.d(x, y, z)
      if (s.body) {
        const h = Math.max(SOFT - Math.abs(soft - d), 0) / SOFT
        soft = Math.min(soft, d) - h * h * SOFT * 0.25
      } else if (d < hard) hard = d
    }
    return soft < hard ? soft : hard
  }
  const shadow = (p) => {
    const list = near(p, light, 3, 0.12)
    if (!list.length) return 1
    let res = 1
    let t = 0.02
    for (let i = 0; i < 40 && t < 2.6; i++) {
      const h = map(list, p[0] + light[0] * t, p[1] + light[1] * t, p[2] + light[2] * t)
      if (h < 0.0008) return 0
      res = Math.min(res, (7 * h) / t)
      t += Math.min(0.14, Math.max(0.012, h))
    }
    return res * res * (3 - 2 * res)
  }
  const occlusion = (p, n) => {
    const list = items.filter((s) => len(sub(s.c, p)) < s.r + 0.3)
    let o = 0
    let w = 1
    for (let i = 1; i <= 5; i++) {
      const h = 0.028 * i
      o += Math.max(0, h - map(list, p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h)) * w
      w *= 0.78
    }
    return Math.max(0, 1 - 2.6 * o)
  }

  const N = size * ss
  const acc = new Float32Array(size * size * 4)
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const sx = ((i + 0.5) / N - 0.5) * span
      const sy = (0.5 - (j + 0.5) / N) * span
      const target = add(mid, add(mul(right, sx), mul(up, sy)))
      // Mild perspective: rays start from one eye a good way back.
      const eye = add(mid, mul(back, dist))
      const d = norm(sub(target, eye))
      const tFloor = d[1] < -1e-4 ? (floor - eye[1]) / d[1] : 1e9
      const list = near(eye, d, 20, 0.04)
      let rgb = null
      let alpha = 0
      let t = dist - 2.4
      if (list.length)
        for (let k = 0; k < 90 && t < dist + 2.6; k++) {
          const x = eye[0] + d[0] * t
          const y = eye[1] + d[1] * t
          const z = eye[2] + d[2] * t
          const h = map(list, x, y, z)
          if (h < 0.0012) {
            const e = 0.0015
            const n = norm([
              map(list, x + e, y, z) - map(list, x - e, y, z),
              map(list, x, y + e, z) - map(list, x, y - e, z),
              map(list, x, y, z + e) - map(list, x, y, z - e),
            ])
            const p = [x, y, z]
            // Colour: every shape touching this point, the closest counts most.
            let sum = 0
            const col = [0, 0, 0]
            let gloss = 0
            for (const s of list) {
              const w = Math.exp(-Math.max(0, s.d(x, y, z) + 0.002) / 0.0045) * (s.weight ?? 1)
              sum += w
              col[0] += s.rgb[0] * w
              col[1] += s.rgb[1] * w
              col[2] += s.rgb[2] * w
              gloss += (s.body ? 0.16 : 0.32) * w
            }
            const sh = shadow(add(p, mul(n, 0.006)))
            const ao = occlusion(p, n)
            const lam = Math.max(0, dot(n, light))
            const wrap = Math.max(0, dot(n, light) * 0.6 + 0.4)
            const sky = 0.5 + 0.5 * n[1]
            const half = norm(add(light, back))
            const spec = Math.max(0, dot(n, half)) ** 38 * sh
            const edge = Math.max(0, dot(n, rim)) ** 2 * (1 - Math.max(0, dot(n, back))) ** 1.5
            const key = 0.86 * (0.72 * lam * sh + 0.28 * wrap * (0.45 + 0.55 * sh))
            // The shade leans to violet, so the figure belongs to its tile.
            const amb = [0.27 + 0.13 * sky, 0.24 + 0.14 * sky, 0.36 + 0.14 * sky]
            rgb = col.map((c, q) => {
              const base = c / sum
              return base * (key * 1.12 + amb[q] * ao) + (gloss / sum) * spec + edge * 0.35 * [0.8, 0.72, 1][q] * (0.25 + base)
            })
            alpha = 1
            break
          }
          t += h * 0.92
        }
      if (!rgb && tFloor < 1e8) {
        const p = [eye[0] + d[0] * tFloor, floor + 0.002, eye[2] + d[2] * tFloor]
        const dark = 1 - shadow(p) * (0.55 + 0.45 * occlusion(p, [0, 1, 0]))
        const fade = Math.max(0, 1 - Math.hypot(sx, sy * 1.2) / (span * 0.56))
        alpha = 0.42 * dark * Math.min(1, fade * 2.2)
        rgb = [0.012, 0.004, 0.05]
      }
      if (alpha > 0) {
        const o = ((j / ss) | 0) * size * 4 + ((i / ss) | 0) * 4
        for (let q = 0; q < 3; q++) acc[o + q] += Math.min(1, Math.max(0, rgb[q])) ** (1 / 2.2) * alpha
        acc[o + 3] += alpha
      }
    }
  const out = new Uint8ClampedArray(size * size * 4)
  for (let o = 0; o < acc.length; o += 4) {
    const a = acc[o + 3]
    if (a > 0) for (let q = 0; q < 3; q++) out[o + q] = (acc[o + q] / a) * 255
    out[o + 3] = (a / (ss * ss)) * 255
  }
  return out
}
