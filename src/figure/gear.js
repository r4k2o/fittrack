// The equipment, built the way a gym's is: frames of square steel tube with rubber feet,
// cushions on a board, weight stacks that rise with the cable, plates with a rim and a hub.
// Everything is a list of simple shapes; `grip` marks what a hand can close around.

import { add, cross, dot, len, lerp, mul, norm, sub } from './vec.js'

export const FRAME = '#a3a7ad'
export const DARK = '#2a2c31'
export const STEEL = '#dcdfe3'
export const RUBBER = '#1c1d20'
export const CUSHION = '#1a1b1f'
export const ACCENT = '#f08a24'
export const BAND = '#f5a623'
const rad = (d) => (d * Math.PI) / 180
const Y = [0, 1, 0]
const SIDES = [-1, 1]

// ---- Simple shapes ---------------------------------------------------------------------------

export const rod = (a, b, r = 0.014, color = STEEL, more = {}) => ({ kind: 'rod', a, b, ra: r, color, finish: color === STEEL ? 'steel' : color === FRAME ? 'paint' : 'rubber', ...more })
export const tube = (a, b, r = 0.012, color = STEEL, more = {}) => ({ kind: 'cone', a, b, ra: r, rb: r, color, finish: color === STEEL ? 'steel' : color === FRAME ? 'paint' : 'rubber', ...more })
const box = (c, size, axes, color, finish, more = {}) => ({ kind: 'box', c, size, axes, round: Math.min(0.006, ...size.map((s) => s * 0.9)), color, finish, ...more })

/** A rounded block; tilt turns it around the x axis, turn around the y axis. */
export function block(c, size, { tilt = 0, turn = 0, color = DARK, finish = color === FRAME ? 'paint' : color === STEEL ? 'steel' : 'rubber', round = 0.008, ...more } = {}) {
  const t = rad(tilt)
  const q = rad(turn)
  const x = [Math.cos(q), 0, -Math.sin(q)]
  const z0 = [Math.sin(q), 0, Math.cos(q)]
  const y = add(mul(Y, Math.cos(t)), mul(z0, Math.sin(t)))
  const z = add(mul(z0, Math.cos(t)), mul(Y, -Math.sin(t)))
  return { kind: 'box', c, size, axes: [x, y, z], round: Math.min(round, ...size.map((s) => s * 0.95)), color, finish, ...more }
}

/** Square steel tube from a to b; `w` across, `h` the other way, both half widths. */
export function beam(a, b, { w = 0.026, h = w, color = FRAME, ...more } = {}) {
  const d = sub(b, a)
  const y = norm(d)
  const x = Math.abs(y[1]) > 0.97 ? [1, 0, 0] : norm(cross(Y, y))
  return box(lerp(a, b, 0.5), [w, len(d) / 2, h], [x, y, cross(x, y)], color, color === STEEL ? 'steel' : 'paint', more)
}

/** A cushion on its board. `size` is half of it; the thinnest side is how thick it is, `board` which way the board lies. */
export function cushion(c, size, { tilt = 0, turn = 0, board = -1, ...more } = {}) {
  const pad = block(c, size, { tilt, turn, color: CUSHION, finish: 'pad', round: Math.min(...size) * 0.9, ...more })
  const thin = size.indexOf(Math.min(...size))
  const flat = size.map((s, i) => (i === thin ? 0.008 : s * 0.93))
  return [pad, { ...pad, c: add(c, mul(pad.axes[thin], board * size[thin] * 0.95)), size: flat, round: 0.006, color: DARK, finish: 'rubber' }]
}
/** A round cushion on its axle, for shins, thighs and heels. */
export const roll = (a, b, r = 0.048, more = {}) => {
  const d = mul(norm(sub(b, a)), 0.022)
  return [rod(a, b, r, CUSHION, { finish: 'pad', soft: true, ...more }), rod(sub(a, d), add(b, d), 0.013, STEEL, more)]
}
/** A tube along several points. */
export const pipe = (pts, r = 0.015, color = FRAME, more = {}) => pts.slice(1).map((q, i) => tube(pts[i], q, r, color, more))

/** Two rubber feet under a beam that lies across the floor. */
const feet = (a, b, more = {}) => [a, b].map((p) => block([p[0], 0.012, p[2]], [0.034, 0.012, 0.034], { color: RUBBER, ...more }))
/** A beam on the floor, with its feet. */
export const ground = (a, b, more = {}) => [beam([a[0], 0.046, a[1]], [b[0], 0.046, b[1]], { w: 0.026, h: 0.022, ...more }), ...feet([a[0], 0, a[1]], [b[0], 0, b[1]], more.loose ? { loose: true } : {})]

// ---- Weights ------------------------------------------------------------------------------------

/** Plates on a sleeve, from `p` outwards; radius and thickness in metres. */
const plates = (p, out, list) => {
  let k = 0
  return list.map(([r, t]) => {
    const s = { kind: 'plate', a: add(p, mul(out, k)), b: add(p, mul(out, k + t)), ra: r, color: RUBBER, finish: 'rubber' }
    k += t + 0.003
    return s
  })
}

/** A barbell with its sleeves, collars and plates; `r` is the radius of the biggest plate. */
export function barbell(c, { half = 0.76, r = 0.19, inner = 0.53, more = 0 } = {}) {
  const p = (k) => [c[0] + k, c[1], c[2]]
  const load = [[r, 0.036], ...(r > 0.15 ? [[r * 0.72, 0.026]] : []), ...Array(more).fill([r, 0.036])]
  const end = inner + load.reduce((s, [, t]) => s + t + 0.003, 0)
  return [
    rod(p(-inner), p(inner), 0.0135, STEEL, { grip: true }),
    ...SIDES.flatMap((s) => [
      rod(p(s * inner), p(s * half), 0.022),
      rod(p(s * (inner - 0.022)), p(s * inner), 0.034),
      rod(p(s * end), p(s * (end + 0.02)), 0.031, DARK),
      ...plates(p(s * inner), [s, 0, 0], load),
    ]),
  ]
}

/** The SZ bar: short, with small plates and a kink where the hands go. */
export function ezbar(c, half = 0.4) {
  const p = (x, y = 0) => add(c, [x, y, 0])
  const pts = [p(-half + 0.1), p(-0.19), p(-0.1, 0.028), p(0, -0.004), p(0.1, 0.028), p(0.19), p(half - 0.1)]
  return [
    ...pts.slice(1).map((q, i) => tube(pts[i], q, 0.0135, STEEL, { grip: true })),
    ...SIDES.flatMap((s) => [rod(p(s * (half - 0.12)), p(s * half), 0.022), rod(p(s * (half - 0.13)), p(s * (half - 0.11)), 0.032), ...plates(p(s * (half - 0.11)), [s, 0, 0], [[0.105, 0.03], [0.08, 0.022]]), rod(p(s * (half - 0.05)), p(s * (half - 0.032)), 0.03, DARK)]),
  ]
}

export function dumbbell(c, axis = [1, 0, 0], { size = 1 } = {}) {
  const w = norm(axis)
  const p = (k) => add(c, mul(w, k * size))
  return [
    rod(p(-0.07), p(0.07), 0.0155, STEEL, { grip: true }),
    ...SIDES.flatMap((s) => [{ kind: 'bell', a: p(s * 0.064), b: p(s * 0.142), ra: 0.066 * size, color: RUBBER, finish: 'rubber' }, rod(p(s * 0.058), p(s * 0.067), 0.03 * size), rod(p(s * 0.1405), p(s * 0.1435), 0.024 * size)]),
  ]
}

/** A kettlebell hanging from `c` along `out`. */
export function kettlebell(c, out) {
  const at = (x, z) => add(add(c, [x, 0, 0]), mul(out, z))
  return [
    { kind: 'cone', a: at(0, 0.155), b: at(0, 0.165), ra: 0.098, rb: 0.096, color: RUBBER, finish: 'rubber' },
    rod(at(0, 0.2), at(0, 0.262), 0.066, RUBBER),
    tube(at(-0.05, 0), at(0.05, 0), 0.0165, STEEL, { grip: true }),
    ...SIDES.map((s) => tube(at(s * 0.05, 0), at(s * 0.068, 0.085), 0.0165, STEEL)),
  ]
}

/** Plates parked on the pegs of a machine. */
export const loaded = (p, out, r = 0.15, n = 1) => [rod(add(p, mul(out, -0.01)), add(p, mul(out, 0.05 + n * 0.04)), 0.019), ...plates(p, out, Array(n).fill([r, 0.036]))]

// ---- Benches and seats -----------------------------------------------------------------------------

/** A bench: the cushion lies around `c`, tilted like the back on it. */
export function bench(c, length = 1.15, { tilt = 0, width = 0.145, legs = true } = {}) {
  const t = rad(tilt)
  const z = [0, -Math.sin(t), Math.cos(t)]
  const on = (k, down = 0) => add(add(c, mul(z, k)), [0, -down, 0])
  const h = length / 2
  const out = [cushion(c, [width, 0.032, h], { tilt })]
  if (legs) {
    out.push(beam(on(-h + 0.1, 0.066), on(h - 0.1, 0.066), { w: 0.03, h: 0.024 }))
    for (const s of SIDES) {
      const e = on(s * (h - 0.15), 0.08)
      out.push(beam(e, [0, 0.05, e[2] + s * 0.05]), ground([-0.2, e[2] + s * 0.05], [0.2, e[2] + s * 0.05]))
    }
  }
  return out
}

/** Two posts with hooks behind a bench, for the bar. */
export const posts = (z, h, { x = 0.42, hook = 0.05 } = {}) =>
  SIDES.map((s) => [beam([s * x, 0.05, z], [s * x, h, z], { w: 0.027 }), ground([s * x, z - 0.24], [s * x, z + 0.3]), block([s * x, h - 0.06, z + 0.04], [0.02, 0.008, hook], { color: DARK }), block([s * x, h - 0.035, z + 0.04 + hook], [0.02, 0.03, 0.007], { color: DARK })])

/** Seat and back rest of a machine or an upright bench, under and behind these hips. */
export function seat(hip, { tilt = 0, back = true, post = true, high = 0.3, wide = 0.15 } = {}) {
  const t = rad(tilt)
  const top = hip[1] - 0.092
  const out = [cushion([0, top - 0.032, hip[2] + 0.07], [0.165, 0.032, 0.185])]
  const u = [0, Math.cos(t), Math.sin(t)]
  const f = [0, -Math.sin(t), Math.cos(t)]
  const behind = (k, off) => add(add(hip, mul(u, k)), mul(f, off))
  if (back) {
    out.push(cushion(behind(high, -0.122), [wide, high, 0.034], { tilt }))
    out.push(beam(behind(-0.05, -0.185), behind(high * 1.55, -0.185), { w: 0.03, h: 0.022 }))
  }
  if (post) {
    const z = hip[2] + 0.05
    out.push(beam([0, 0.05, z], [0, top - 0.06, z], { w: 0.032 }), beam([0, top - 0.078, z - 0.24], [0, top - 0.078, z + 0.14], { w: 0.028, h: 0.02 }))
    out.push(ground([0, z - 0.42], [0, z + 0.22]), ground([-0.23, z - 0.42], [0.23, z - 0.42]), ground([-0.2, z + 0.22], [0.2, z + 0.22]))
    if (back) out.push(beam([0, 0.06, z - 0.38], behind(high * 0.9, -0.2), { w: 0.026, h: 0.022 }))
  }
  return out
}

// ---- Cables ---------------------------------------------------------------------------------------------

/**
 * A weight stack at `at` on the floor, facing `face`, with the upper plates raised by `lift`.
 * `y` is the height of the pulley its cable leaves from.
 */
export function stack(at, face, { lift = 0, y = 1.7, high = 1.92, carriage = true, plates: n = 13, loose = true } = {}) {
  const side = cross(Y, face)
  const p = (s, h, f = 0) => add(add([at[0], h, at[1]], mul(side, s)), mul(face, f))
  const own = { loose }
  const slab = (h, w, t, d, color, finish = 'rubber') => box(p(0, h), [w, t, d], [side, Y, face], color, finish, { ...own, round: 0.004 })
  const up = Math.max(0, Math.min(0.62, lift))
  const moved = 5
  const out = [
    beam(p(-0.2, 0.04), p(0.2, 0.04), { w: 0.06, h: 0.028, ...own }),
    beam(p(-0.2, high), p(0.2, high), { w: 0.045, h: 0.026, ...own }),
    ...SIDES.map((s) => beam(p(s * 0.178, 0.05), p(s * 0.178, high), { w: Math.abs(side[0]) > 0.5 ? 0.022 : 0.034, h: Math.abs(side[0]) > 0.5 ? 0.034 : 0.022, ...own })),
    ...SIDES.map((s) => rod(p(s * 0.085, 0.07), p(s * 0.085, high - 0.02), 0.0085, STEEL, own)),
    // a sheet of dark steel behind the plates
    box(p(0, high * 0.42 + 0.06, -0.066), [0.158, high * 0.4, 0.004], [side, Y, face], DARK, 'rubber', { ...own, round: 0.002 }),
    rod(p(0, 0.1 + n * 0.031 + up, 0), p(0, high - 0.03, 0), 0.0045, DARK, own),
  ]
  for (let i = 0; i < n; i++) out.push(slab(0.095 + i * 0.031 + (i >= n - moved ? up : 0), 0.135, 0.0138, 0.047, RUBBER))
  out.push(rod(p(-0.03, 0.095 + (n - moved) * 0.031 + up, 0.045), p(-0.03, 0.095 + (n - moved) * 0.031 + up, 0.075), 0.009, ACCENT, own))
  if (carriage) out.push(box(p(0, y, 0.062), [0.05, 0.075, 0.018], [side, Y, face], DARK, 'rubber', own), beam(p(0, 0.05, 0.062), p(0, high, 0.062), { w: 0.02, h: 0.012, color: STEEL, ...own }))
  return out
}

/** A cable from its pulley to a handle, with the tower behind the pulley. The stack rises as it is pulled out. */
export function cable(from, to, { tower = true, face, rest = 0.3 } = {}) {
  const out = [tube(from, to, 0.0048, DARK, { loose: true })]
  const f = face ?? (Math.abs(from[0]) > 0.5 && Math.abs(from[0]) > Math.abs(from[2]) * 0.7 ? [-Math.sign(from[0]), 0, 0] : [0, 0, -Math.sign(from[2] || 1)])
  const axle = cross(Y, f)
  out.push(rod(add(from, mul(axle, -0.012)), add(from, mul(axle, 0.012)), 0.043, RUBBER, { loose: true }), rod(add(from, mul(axle, -0.022)), add(from, mul(axle, 0.022)), 0.014, STEEL, { loose: true }))
  if (tower) out.push(stack([from[0] - f[0] * 0.125, from[2] - f[2] * 0.125], f, { y: from[1], lift: (len(sub(to, from)) - rest) * 0.5 }))
  return out
}

/** A handle for one hand on a strap that comes together at `end`. */
export function stirrup(hand, axis, end) {
  const w = mul(norm(axis), 0.058)
  const to = add(hand, mul(norm(sub(end, hand)), 0.13))
  return [rod(sub(hand, w), add(hand, w), 0.0145, RUBBER, { grip: true }), tube(sub(hand, w), to, 0.006, DARK), tube(add(hand, w), to, 0.006, DARK), tube(to, add(to, mul(norm(sub(end, hand)), 0.03)), 0.009, STEEL)]
}
/** Where the cable of a stirrup ends. */
export const ring = (hand, end) => add(hand, mul(norm(sub(end, hand)), 0.15))

/** A straight bar between two hands and past them, hanging from a cable. */
export const handle = (hands, over = 0.07, r = 0.0135, color = STEEL) => {
  const [a, b] = hands
  const w = mul(sub(a, b), over / Math.max(0.05, Math.abs(a[0] - b[0])))
  return [rod(add(a, w), sub(b, w), r, color, { grip: true }), ...[add(a, w), sub(b, w)].map((p, i) => rod(p, add(p, [i ? -0.008 : 0.008, 0, 0]), r * 1.5, DARK))]
}

/** A rope from its knot past both hands, with a stopper below each. */
export const rope = (from, hands) =>
  hands.flatMap((h) => {
    const d = norm(sub(h, from))
    return [tube(from, h, 0.0125, '#3c3e44', { finish: 'band' }), tube(add(h, mul(d, -0.05)), add(h, mul(d, 0.05)), 0.0135, '#3c3e44', { finish: 'band', grip: true }), { kind: 'cone', a: add(h, mul(d, 0.055)), b: add(h, mul(d, 0.075)), ra: 0.023, rb: 0.025, color: RUBBER, finish: 'rubber' }]
  })

/** An elastic band through these points. */
export const band = (...pts) => pts.slice(1).map((q, i) => tube(pts[i], q, 0.0105, BAND, { finish: 'band' }))
/** The same with a handle for the hand it starts in. */
export const pulled = (hand, axis, ...pts) => {
  const w = mul(norm(axis), 0.05)
  const to = add(hand, mul(norm(sub(pts[0], hand)), 0.09))
  return [rod(sub(hand, w), add(hand, w), 0.0145, RUBBER, { grip: true }), tube(sub(hand, w), to, 0.006, DARK), tube(add(hand, w), to, 0.006, DARK), ...band(to, ...pts)]
}

// ---- Larger frames -----------------------------------------------------------------------------------------

/** The two uprights of a multipress with its bar and rails. */
export function smith(c) {
  const X = 0.6
  const z = c[2]
  return [
    rod([-X, c[1], z], [X, c[1], z], 0.0145, STEEL, { grip: true }),
    ...SIDES.flatMap((s) => [
      block([s * X, c[1], z], [0.03, 0.055, 0.03], { color: DARK }),
      rod([s * (X + 0.03), c[1], z], [s * (X + 0.17), c[1], z], 0.021),
      ...plates([s * (X + 0.04), c[1], z], [s, 0, 0], [[0.17, 0.036], [0.12, 0.026]]),
      rod([s * X, 0.06, z], [s * X, 1.96, z], 0.0125, STEEL, { loose: true }),
      beam([s * X, 0.05, z - 0.075], [s * X, 2.0, z - 0.075], { w: 0.028, loose: true }),
      ground([s * X, z - 0.5], [s * X, z + 0.55], { loose: true }),
    ]),
    beam([-X, 1.98, z - 0.075], [X, 1.98, z - 0.075], { loose: true }),
    beam([-X, 0.05, z - 0.45], [X, 0.05, z - 0.45], { loose: true }),
  ]
}

/** A frame with a bar on top to hang from. */
export function gallows(y, z, { half = 0.6, behind = 0.34, bar = [] } = {}) {
  const back = z + behind
  const s = Math.sign(behind) || 1
  return [
    bar.length ? bar : rod([-half, y, z], [half, y, z], 0.0155, STEEL, { grip: true }),
    SIDES.map((k) => [
      beam([k * half, 0.05, back], [k * half, y + 0.03, back], { w: 0.03, loose: true }),
      beam([k * half, y, back], [k * half, y, z - s * 0.02], { w: 0.022, h: 0.026, loose: true }),
      beam([k * half, y - 0.24, back], [k * half, y - 0.02, back - s * 0.2], { w: 0.016, h: 0.018, loose: true }),
      ground([k * half, back - s * 0.62], [k * half, back + s * 0.28], { loose: true }),
    ]),
    beam([-half, y - 0.02, back], [half, y - 0.02, back], { w: 0.026, loose: true }),
    beam([-half, 0.3, back], [half, 0.3, back], { w: 0.022, loose: true }),
  ]
}

/** A thin mat for work on the floor. */
export const mat = (z = 0, half = 0.95) => block([0, 0.007, z], [0.32, 0.007, half], { color: '#3b3f47', finish: 'pad', round: 0.006 })
/** A box to step or sit on. */
export const plinth = (c, size) => [block(c, size, { color: DARK, finish: 'rubber', round: 0.012 }), block([c[0], c[1] + size[1] - 0.004, c[2]], [size[0] * 0.97, 0.008, size[2] * 0.97], { color: '#45484f', finish: 'pad', round: 0.006 })]

export { add, cross, dot, len, lerp, mul, norm, sub }
