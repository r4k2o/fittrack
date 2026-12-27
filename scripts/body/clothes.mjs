// What the athlete wears, made from his own skin where it can be: shorts and hair are lifted
// off the body and keep its bones, so they move with it. The shoes are drawn from cross-sections.

import { add, clip, dot, mul, norm, normals, sub } from './makehuman.mjs'

export const MATERIAL = { skin: 0, cloth: 1, shoe: 2, sole: 3, hair: 4, eye: 5, sock: 6 }
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const WAIST = 0.078
export const HEM = -0.182

/** Evens the mesh out, as cloth does over folds; the cut edges stay where they are. */
function relax({ verts, tris }, rounds, hold = () => 1) {
  const key = (i) => verts[i].weld
  const next = new Map()
  for (const t of tris)
    t.forEach((i, k) => {
      const j = t[(k + 1) % 3]
      for (const [a, b] of [[i, j], [j, i]]) {
        if (!next.has(key(a))) next.set(key(a), new Map())
        next.get(key(a)).set(key(b), b)
      }
    })
  for (let r = 0; r < rounds; r++) {
    const to = verts.map((q, i) => {
      const n = [...next.get(key(i)).values()]
      const mid = mul(n.reduce((s, j) => add(s, verts[j].p), [0, 0, 0]), 1 / n.length)
      const k = 0.5 * hold(q)
      return q.edge ? [mid[0] * k + q.p[0] * (1 - k), q.p[1], mid[2] * k + q.p[2] * (1 - k)] : add(q.p, mul(sub(mid, q.p), k))
    })
    verts.forEach((q, i) => (q.p = to[i]))
  }
}

/** The open edges of a mesh as pairs of corners, the inside to the left. */
function rim({ verts, tris }) {
  const count = new Map()
  const name = (i, j) => [verts[i].weld, verts[j].weld].map(String).sort().join('#')
  for (const t of tris) t.forEach((i, k) => count.set(name(i, t[(k + 1) % 3]), (count.get(name(i, t[(k + 1) % 3])) ?? 0) + 1))
  return tris.flatMap((t) => t.map((i, k) => [i, t[(k + 1) % 3]])).filter(([i, j]) => count.get(name(i, j)) === 1)
}

export function shorts(body) {
  const m = clip(clip(body, (p) => WAIST + 0.012 * smooth(0.02, -0.06, p[2]) - p[1]), (p) => (Math.abs(p[0]) > 0.3 ? -1 : p[1] - HEM))
  // The cheeks and the crease between them do not show through cloth.
  normals(m)
  for (const q of m.verts) q.skin = { p: q.p, n: q.n }
  relax(m, 26, (q) => (q.p[1] > -0.12 ? 1 : 0.3))
  // smoothing pulls the cloth inwards: wherever it would cut into the skin it goes back out
  for (const q of m.verts) q.p = add(q.p, mul(q.skin.n, Math.max(0, 0.002 - dot(sub(q.p, q.skin.p), q.skin.n))))
  normals(m)
  for (const q of m.verts) {
    const leg = smooth(-0.05, HEM, q.p[1])
    const side = 0.5 + 0.5 * Math.abs(q.n[0])
    q.p = add(q.p, mul(q.n, 0.0075 + 0.0105 * leg * side + 0.0018 * Math.sin(q.p[0] * 70 + q.p[2] * 90) * leg))
    q.mat = MATERIAL.cloth
  }
  // the hem is turned in, so the cloth has a thickness
  const inner = new Map()
  const tuck = (i) => {
    if (!inner.has(i)) {
      inner.set(i, m.verts.length)
      const q = m.verts[i]
      m.verts.push({ ...q, p: add(q.p, [-q.n[0] * 0.013, q.p[1] < 0 ? 0.006 : -0.004, -q.n[2] * 0.013]), weld: `in${q.weld}` })
    }
    return inner.get(i)
  }
  for (const [i, j] of rim(m)) m.tris.push([j, i, tuck(i)], [j, tuck(i), tuck(j)])
  normals(m)
  return m
}

/** How far a point of the head lies inside the hairline, in metres. */
export function hairline(p) {
  const az = (Math.abs(Math.atan2(p[0], p[2] - 0.045)) * 180) / Math.PI
  const line = [[0, 0.694], [22, 0.691], [38, 0.684], [47, 0.668], [54, 0.664], [66, 0.66], [72, 0.622], [84, 0.62], [90, 0.652], [108, 0.655], [120, 0.63], [135, 0.594], [160, 0.578], [180, 0.575]]
  let y = line[0][1]
  for (let i = 1; i < line.length; i++) if (az >= line[i - 1][0]) y = line[i - 1][1] + ((line[i][1] - line[i - 1][1]) * Math.min(1, (az - line[i - 1][0]) / (line[i][0] - line[i - 1][0])))
  return p[1] - y
}

export function hair(body) {
  const m = clip(clip(body, (p) => p[1] - 0.565), (p) => hairline(p))
  relax(m, 3)
  normals(m)
  for (const q of m.verts) {
    const [x, y, z] = q.p
    const up = smooth(0.655, 0.7, y)
    const front = smooth(0.05, 0.13, z)
    // short at the sides, longer on top, brushed up a little over the forehead
    const thick = 0.0035 + 0.0125 * up + 0.006 * up * front
    const lock = 0.0022 * up * (Math.sin(x * 210 + z * 60) + Math.sin(z * 170 - x * 120))
    q.p = add(q.p, add(mul(q.n, (thick + lock) * smooth(-0.001, 0.012, hairline(q.p))), [0, 0.004 * up * front, 0.002 * up * front]))
    q.mat = MATERIAL.hair
  }
  normals(m)
  return m
}

/** z, middle, half width and height over the ground of a trainer, in the rest pose of the left foot. */
const LAST = [
  [-0.0515, 0.18, 0.001, 0.04],
  [-0.0505, 0.18, 0.012, 0.05],
  [-0.047, 0.18, 0.024, 0.074],
  [-0.036, 0.181, 0.033, 0.092],
  [-0.015, 0.182, 0.0385, 0.1],
  [0.012, 0.183, 0.0405, 0.101],
  [0.035, 0.184, 0.0415, 0.097],
  [0.058, 0.185, 0.043, 0.087],
  [0.083, 0.186, 0.0455, 0.075],
  [0.108, 0.186, 0.048, 0.064],
  [0.132, 0.185, 0.049, 0.056],
  [0.155, 0.183, 0.0475, 0.051],
  [0.176, 0.18, 0.0425, 0.047],
  [0.194, 0.177, 0.034, 0.042],
  [0.207, 0.174, 0.022, 0.035],
  [0.2125, 0.173, 0.01, 0.027],
  [0.214, 0.173, 0.001, 0.02],
]
export const SOLE = 0.013

export function shoe(side, joints, bones) {
  const ground = joints['foot.L'][1] - 0.0655
  const verts = []
  const tris = []
  const s = side === 'L' ? 1 : -1
  const foot = bones.indexOf(`foot.${side}`)
  const toe = bones.indexOf(`toe.${side}`)
  const strip = (row, mat) => {
    const from = verts.length
    const n = row(LAST[0]).length
    for (const l of LAST) {
      const bend = smooth(joints['toe.L'][2] - 0.035, joints['toe.L'][2] + 0.02, l[0])
      for (const [x, y] of row(l)) verts.push({ p: [s * (l[1] + x), ground + y, l[0]], uv: [0, 0], w: new Map([[foot, 1 - bend], [toe, bend]]), mat, weld: `${mat}${side}${verts.length}` })
    }
    for (let j = 0; j + 1 < LAST.length; j++)
      for (let i = 0; i + 1 < n; i++) {
        const a = from + j * n + i
        const quad = [[a, a + 1, a + n], [a + 1, a + n + 1, a + n]]
        tris.push(...quad.map((t) => (s > 0 ? t : [t[0], t[2], t[1]])))
      }
  }
  // round from the outside over the top to the inside, then the sole the other way
  strip(([, , w, h]) => Array.from({ length: 13 }, (_, i) => {
    const t = (i / 12) * Math.PI
    const c = Math.cos(t)
    return [-Math.sign(c) * Math.abs(c) ** 0.75 * w * 0.985, 0.008 + (h - 0.008) * Math.sin(t) ** 0.8]
  }).reverse(), MATERIAL.shoe)
  strip(([z, , w]) => {
    const rise = 0.006 * smooth(0.15, 0.21, z)
    return [[-w, 0.014 + rise], [-w * 1.05, 0.011 + rise], [-w * 1.05, -SOLE + 0.004 + rise], [-w * 0.95, -SOLE + rise], [w * 0.95, -SOLE + rise], [w * 1.05, -SOLE + 0.004 + rise], [w * 1.05, 0.011 + rise], [w, 0.014 + rise]]
  }, MATERIAL.sole)
  const m = { verts, tris }
  normals(m)
  return m
}

export function sock(body, joints) {
  const y = joints['foot.L'][1]
  const m = clip(clip(body, (p) => p[1] - (y - 0.012)), (p) => y + 0.062 - p[1])
  normals(m)
  for (const q of m.verts) {
    q.p = add(q.p, mul(q.n, 0.0022 + 0.0012 * smooth(y + 0.05, y + 0.062, q.p[1])))
    q.mat = MATERIAL.sock
  }
  return m
}

/** The eyeballs; `uv` holds how far a point is from the middle of the look, for iris and pupil. */
export function eyes(ball) {
  const m = ball
  normals(m)
  const mid = [0, 1, 2].map((k) => (Math.min(...m.verts.map((q) => q.p[k])) + Math.max(...m.verts.map((q) => q.p[k]))) / 2)
  for (const q of m.verts) {
    const d = norm(sub(q.p, mid))
    q.uv = [Math.min(1, Math.acos(Math.min(1, Math.max(-1, dot(d, norm([mid[0] * -0.6, -0.002, 0.1]))))) / 1.6), 0]
    q.mat = MATERIAL.eye
  }
  return m
}
