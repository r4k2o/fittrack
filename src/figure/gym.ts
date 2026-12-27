// The gym around the figure: grey and dim, so that the athlete stands out. Four walls with
// tall windows, racks and machines along them, light strips and steel trusses under the roof.
// It never moves, and it stays far enough away for the camera to turn around the athlete.

import { bench, block, dumbbell, FRAME, loaded, rod, RUBBER, stack, STEEL } from './gear.js'
import type { Shape, Vec } from './poses.js'
import { add } from './vec.js'

const HALF = 6.6
const HIGH = 3.9
const WALL = '#54575d'
const DEEP = '#26282c'
const GLASS = '#c9d3dc'
const LAMP = '#f4f6f8'
const ORANGE = '#e07b1c'

type Nested = Shape | Nested[]
const flat = (n: Nested[]): Shape[] => n.flat(9) as Shape[]
const box = (c: Vec, size: Vec, color: string, finish: Shape['finish'] = 'paint'): Shape => ({ kind: 'box', c, size, axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], round: Math.min(0.012, ...size), color, finish })
const post = (a: Vec, b: Vec, w = 0.035, color = DEEP): Shape => {
  const [x, y, z] = [0, 1, 2].map((i) => Math.abs(a[i] - b[i]) / 2 + w)
  return box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [x, y, z], color)
}
const move = (list: Shape[], by: Vec): Shape[] => list.map((s) => ({ ...s, ...(s.c && { c: add(s.c, by) }), ...(s.a && { a: add(s.a, by) }), ...(s.b && { b: add(s.b, by) }) }))
/** Quarter turns around the middle of the room. */
const turn = (list: Shape[], quarters: number): Shape[] => {
  const c = [1, 0, -1, 0][quarters]
  const n = [0, 1, 0, -1][quarters]
  const r = (p: Vec): Vec => [p[0] * c + p[2] * n, p[1], -p[0] * n + p[2] * c]
  return list.map((s) => ({ ...s, ...(s.c && { c: r(s.c) }), ...(s.a && { a: r(s.a) }), ...(s.b && { b: r(s.b) }), ...(s.axes && { axes: s.axes.map(r) as [Vec, Vec, Vec] }) }))
}

/** A window from `x0` to `x1`, divided by thin bars; the wall stands at z = -HALF. */
function window(x0: number, x1: number, low = 0.95, high = 3.15): Shape[] {
  const z = -HALF + 0.05
  const mid = (x0 + x1) / 2
  const cols = Math.round((x1 - x0) / 0.62)
  const rows = 4
  return [
    box([mid, (low + high) / 2, z], [(x1 - x0) / 2, (high - low) / 2, 0.01], GLASS, 'glow'),
    // the street outside, darker towards the ground
    box([mid, low + 0.32, z + 0.012], [(x1 - x0) / 2, 0.32, 0.004], '#8f989f', 'glow'),
    ...Array.from({ length: cols + 1 }, (_, i) => box([x0 + ((x1 - x0) * i) / cols, (low + high) / 2, z + 0.04], [i % cols ? 0.018 : 0.045, (high - low) / 2 + 0.04, 0.03], DEEP)),
    ...Array.from({ length: rows + 1 }, (_, i) => box([mid, low + ((high - low) * i) / rows, z + 0.04], [(x1 - x0) / 2, i % rows ? 0.018 : 0.045, 0.03], DEEP)),
  ]
}

/** Three slanted shelves of dumbbells. */
function shelves(x: number, width: number): Shape[] {
  const z = -HALF + 0.75
  const out: Nested[] = []
  for (const [i, y] of [0.35, 0.72, 1.09].entries()) {
    const depth = z - 0.12 * i
    out.push(block([x, y - 0.09, depth], [width / 2, 0.012, 0.17], { tilt: -14, color: FRAME }))
    const n = Math.floor(width / 0.19)
    for (let k = 0; k < n; k++) out.push(dumbbell([x + (k - (n - 1) / 2) * 0.19, y, depth], [0, 0.22, 1], { size: 1.18 - i * 0.16 }))
  }
  for (const s of [-1, 1]) out.push(post([x + (s * width) / 2, 0, z + 0.12], [x + (s * width) / 2, 0.02, z - 0.4]), post([x + (s * width) / 2, 0, z - 0.34], [x + (s * width) / 2, 1.2, z - 0.34]))
  return flat(out)
}

/** A power rack with a loaded bar. */
function rack(x: number): Shape[] {
  const z = -HALF + 1.15
  const out: Nested[] = []
  for (const s of [-1, 1]) {
    for (const d of [-0.5, 0.45]) out.push(post([x + s * 0.58, 0, z + d], [x + s * 0.58, 2.35, z + d], 0.038, FRAME))
    out.push(post([x + s * 0.58, 2.33, z - 0.5], [x + s * 0.58, 2.33, z + 0.45], 0.038, FRAME), post([x + s * 0.58, 0.04, z - 0.5], [x + s * 0.58, 0.04, z + 0.45], 0.038, FRAME), post([x + s * 0.58, 0.85, z - 0.5], [x + s * 0.58, 0.85, z + 0.45], 0.02))
    const side: Vec = [s, 0, 0]
    out.push(loaded([x + s * 0.7, 1.32, z + 0.56], side, 0.22, 2), loaded([x + s * 0.64, 0.5, z - 0.5], side, 0.22, 3), loaded([x + s * 0.64, 1.1, z - 0.5], side, 0.19, 2))
  }
  out.push(post([x - 0.58, 2.33, z + 0.45], [x + 0.58, 2.33, z + 0.45], 0.03, ORANGE), post([x - 0.58, 2.33, z - 0.5], [x + 0.58, 2.33, z - 0.5], 0.038, FRAME))
  out.push(rod([x - 1.05, 1.32, z + 0.56], [x + 1.05, 1.32, z + 0.56], 0.018, STEEL))
  return flat(out)
}

/** A tree of plates. */
function tree(x: number, z: number): Shape[] {
  const out: Nested[] = [post([x, 0, z], [x, 1.25, z], 0.04, FRAME), post([x - 0.25, 0.03, z], [x + 0.25, 0.03, z], 0.03, FRAME), post([x, 0.03, z - 0.25], [x, 0.03, z + 0.25], 0.03, FRAME)]
  for (const s of [-1, 1]) for (const [y, r] of [[0.32, 0.22], [0.75, 0.19], [1.1, 0.14]]) out.push(loaded([x + s * 0.06, y, z], [s, 0, 0], r, 3))
  return flat(out)
}

const seatOf = (x: number, z: number): Shape[] => move(flat([bench([0, 0.42, 0], 1.2)]), [x, 0, z])

/** A machine with its weight stack: a tower, a seat and its arms. */
function machine(x: number): Shape[] {
  const z = -HALF + 0.8
  return flat([
    stack([x, z], [0, 0, 1], { high: 2.05, lift: 0.2 }),
    post([x, 2.05, z], [x, 2.05, z + 0.9], 0.04, FRAME),
    box([x, 0.46, z + 0.8], [0.18, 0.04, 0.2], RUBBER, 'pad'),
    box([x, 0.86, z + 0.56], [0.15, 0.32, 0.035], RUBBER, 'pad'),
    post([x, 0.04, z], [x, 0.04, z + 1.15], 0.035, FRAME),
    post([x, 0.04, z + 0.8], [x, 0.42, z + 0.8], 0.035, FRAME),
    [-1, 1].map((s) => [post([x + s * 0.36, 0.55, z + 0.5], [x + s * 0.36, 1.35, z + 0.5], 0.025, FRAME), rod([x + s * 0.36, 1.0, z + 0.52], [x + s * 0.36, 1.0, z + 0.86], 0.02, ORANGE)]),
  ])
}

/** One side of the room: wall, windows, columns and what stands in front. */
function side(kind: number): Shape[] {
  const wall = -HALF
  const out: Nested[] = [
    box([0, HIGH / 2, wall - 0.1], [HALF, HIGH / 2, 0.1], WALL),
    box([0, 0.06, wall + 0.02], [HALF, 0.06, 0.03], DEEP),
    [-2.3, 2.3].map((x) => box([x, HIGH / 2, wall + 0.12], [0.2, HIGH / 2, 0.14], '#6a6d73')),
    window(-1.85, 1.85),
    window(-5.9, -2.75),
    window(2.75, 5.9),
  ]
  if (kind === 0) out.push(rack(-1.25), rack(1.55), shelves(-4.4, 2.6), machine(4.1), tree(3.15, wall + 1.3))
  if (kind === 1) out.push(shelves(0, 3.4), rack(-3.7), machine(3.4), machine(4.7), seatOf(0, wall + 1.75))
  if (kind === 2) out.push(machine(-1.35), machine(0), machine(1.35), rack(4.1), shelves(-4.2, 2.4), tree(-2.6, wall + 1.2))
  if (kind === 3) out.push(rack(0), tree(1.75, wall + 1.1), tree(-1.75, wall + 1.1), machine(-3.9), shelves(4.2, 2.6), seatOf(-2.9, wall + 1.7))
  return flat(out)
}

/** Everything that stands around the athlete. */
export function gym(): Shape[] {
  const out: Nested[] = [0, 1, 2, 3].map((q) => turn(side(q), q))
  // the roof: beams with a zigzag between them, tubes of light, a fan
  out.push(box([0, HIGH + 0.05, 0], [HALF, 0.05, HALF], '#1d1f22'))
  for (const z of [-4.4, -1.5, 1.5, 4.4]) {
    out.push(post([-HALF, HIGH - 0.12, z], [HALF, HIGH - 0.12, z], 0.045, '#3a3d42'), post([-HALF, HIGH - 0.6, z], [HALF, HIGH - 0.6, z], 0.035, '#3a3d42'))
    for (let i = 0; i < 16; i++) {
      const x = -HALF + (i * HALF) / 8
      const [a, b] = i % 2 ? [HIGH - 0.6, HIGH - 0.12] : [HIGH - 0.12, HIGH - 0.6]
      out.push(rod([x, a, z], [x + HALF / 8, b, z], 0.018, '#3a3d42'))
    }
  }
  for (const x of [-3, 3]) for (const z of [-3, 0, 3]) out.push(box([x, HIGH - 0.75, z], [0.05, 0.02, 1.1], LAMP, 'glow'), box([x, HIGH - 0.72, z], [0.075, 0.025, 1.14], DEEP))
  out.push(rod([0, HIGH, -3], [0, HIGH - 0.75, -3], 0.025, '#3a3d42'), rod([0, HIGH - 0.88, -3], [0, HIGH - 0.75, -3], 0.13, '#3a3d42'))
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 2 * Math.PI + 0.3
    const d: Vec = [Math.cos(a), 0, Math.sin(a)]
    out.push({ kind: 'box', c: [d[0] * 0.65, HIGH - 0.82, -3 + d[2] * 0.65], size: [0.55, 0.008, 0.07], axes: [d, [0, 1, 0], [-d[2], 0, d[0]]], round: 0.006, color: '#4a4d53', finish: 'paint' })
  }
  return flat(out)
}
