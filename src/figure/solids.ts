// The simple solids the equipment and the gym are built from. Each is a small mesh that is
// placed many times over: centre, three axes, half size, two radii, colour and finish.

import type { Finish, Shape, Vec } from './poses.js'
import { cross, len, lerp, norm, sub } from './vec.js'

export type Kind = Shape['kind']
export const KINDS: Kind[] = ['cone', 'rod', 'box', 'plate', 'bell']
/** Numbers per placed solid, and how they are split into attributes. */
export const PARTS = [3, 3, 3, 3, 3, 2, 4]
export const FLOATS = 21
const FINISH: Finish[] = ['paint', 'steel', 'rubber', 'pad', 'band', 'glow']

/** How far along its axis, how far out, the normal there, and 1 where the surface is bare metal. */
type Ring = [along: number, out: number, nAlong: number, nOut: number, metal: number]

/** A weight plate from one side to the other: hub, recess with a raised ring, rim. */
const HALF_PLATE: Ring[] = [
  [0.98, 0, 1, 0, 1], [0.98, 0.13, 1, 0, 1], [0.92, 0.145, 0.6, 0.8, 1],
  [0.92, 0.15, 1, 0, 0], [0.92, 0.25, 1, 0, 0], [0.86, 0.28, 0.7, 0.7, 0], [0.5, 0.31, 0.7, 0.7, 0],
  [0.45, 0.34, 1, 0.1, 0], [0.45, 0.6, 1, 0, 0], [0.55, 0.615, 0.8, -0.6, 0.35], [0.55, 0.635, 0.8, 0.6, 0.35], [0.45, 0.65, 1, 0, 0],
  [0.45, 0.79, 1, -0.1, 0], [0.6, 0.82, 0.7, -0.7, 0], [0.94, 0.85, 0.8, -0.6, 0], [1, 0.875, 1, 0, 0], [1, 0.955, 1, 0.1, 0], [0.86, 0.99, 0.7, 0.7, 0], [0.6, 1, 0, 1, 0],
]
const PLATE: Ring[] = [...HALF_PLATE.map(([a, r, na, nr, m]): Ring => [-a, r, -na, nr, m]), ...[...HALF_PLATE].reverse()]
/** The head of a dumbbell, from the handle outwards. */
const BELL: Ring[] = [
  [-1, 0, -1, 0, 0], [-1, 0.66, -1, 0, 0], [-0.93, 0.74, -0.8, 0.6, 0], [-0.62, 0.97, -0.55, 0.85, 0], [-0.5, 1, -0.1, 1, 0], [0.5, 1, 0.1, 1, 0], [0.62, 0.97, 0.55, 0.85, 0],
  [0.93, 0.8, 0.7, 0.7, 0], [1, 0.72, 1, 0.1, 0], [1, 0.56, 1, 0, 0], [0.9, 0.53, 0.7, -0.7, 0], [0.88, 0.5, 1, 0, 0], [0.88, 0.38, 1, 0, 0.0], [0.88, 0, 1, 0, 0],
]

/** Corner, normal and bareness: seven numbers per vertex. */
export function mesh(kind: Kind): { data: number[]; index: number[] } {
  const data: number[] = []
  const index: number[] = []
  const grid = (rows: { corner: (i: number) => Vec; normal: (i: number) => Vec; metal?: number }[], cols: number) => {
    const from = data.length / 7
    for (const r of rows) for (let i = 0; i <= cols; i++) data.push(...r.corner(i), ...r.normal(i), r.metal ?? 0)
    for (let j = 0; j + 1 < rows.length; j++)
      for (let i = 0; i < cols; i++) {
        const a = from + j * (cols + 1) + i
        const b = a + cols + 1
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
  }
  const round = (cols: number) => (i: number) => [Math.cos((i / cols) * 2 * Math.PI), Math.sin((i / cols) * 2 * Math.PI)]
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
  } else if (kind === 'plate' || kind === 'bell') {
    const cols = 40
    const dir = round(cols)
    grid(
      (kind === 'plate' ? PLATE : BELL).map(([along, out, na, nr, metal]) => ({
        corner: (i): Vec => [dir(i)[0] * out, along, dir(i)[1] * out],
        normal: (i): Vec => [dir(i)[0] * nr, na, dir(i)[1] * nr],
        metal,
      })),
      cols,
    )
  } else {
    const cols = kind === 'cone' ? 20 : 32
    const dir = round(cols)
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

/** The numbers that place one solid. */
export function instance(s: Shape): number[] {
  const paint = [...linear(s.color), FINISH.indexOf(s.finish)]
  if (s.kind === 'box') {
    const [x, y, z] = s.size!
    const r = s.round ?? 0.03
    return [...s.c!, ...s.axes!.flat(), x - r, y - r, z - r, r, r, ...paint]
  }
  const a = s.a!
  const b = s.b!
  const axis = sub(b, a)
  const y = len(axis) < 1e-6 ? ([0, 1, 0] as Vec) : norm(axis)
  const x = norm(cross(Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], y))
  const z = cross(x, y)
  const half = len(axis) / 2
  const place = [...lerp(a, b, 0.5), ...x, ...y, ...z]
  if (s.kind === 'cone') return [...place, 0, half, 0, s.ra!, s.rb ?? s.ra!, ...paint]
  if (s.kind === 'rod') {
    const r = Math.min(0.012, s.ra! * 0.4, half)
    return [...place, s.ra! - r, half - r, s.ra! - r, r, r, ...paint]
  }
  return [...place, s.ra!, half, s.ra!, 0, 0, ...paint]
}

/** All solids of a scene in one buffer per kind. */
export function placed(shapes: Shape[]): Map<Kind, Float32Array> {
  const lists = new Map<Kind, number[]>(KINDS.map((k) => [k, []]))
  for (const s of shapes) lists.get(s.kind)!.push(...instance(s))
  return new Map([...lists].map(([k, l]) => [k, new Float32Array(l)]))
}
