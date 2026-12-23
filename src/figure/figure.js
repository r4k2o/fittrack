// The clay figure: a torso, a head and four limbs that reach for given points. Lengths are
// metres, a little stockier than life so a pose still reads at the size of a thumbnail.
// x is left and right, y up, and the figure faces +z. Muscles are coloured pads on the body.

import { add, cross, dot, lerp, mul, norm, sub, len } from './vec.js'

export const SKIN = '#f3efff'
export const HOT = '#ff4a26'
export const PAD = '#2b2350'
export const METAL = '#c9c4e8'
export const PLATE = '#1d1838'
export const BAND = '#ffc531'

const UPPER = 0.28
const FORE = 0.26
const THIGH = 0.4
const SHIN = 0.4
export const TORSO = 0.48
const rad = (d) => (d * Math.PI) / 180
const flip = (p) => [-p[0], p[1], p[2]]

/** Two bones from a to a target; the joint bends towards `pole`. */
function reach(a, target, l1, l2, pole) {
  const d = sub(target, a)
  const full = len(d)
  const dist = Math.min(l1 + l2 - 0.004, Math.max(Math.abs(l1 - l2) + 0.02, full))
  const dir = norm(d)
  let side = sub(pole, mul(dir, dot(pole, dir)))
  side = len(side) < 1e-4 ? norm(cross(dir, [1, 0, 0])) : norm(side)
  const cos = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos))
  return { joint: add(a, add(mul(dir, l1 * cos), mul(side, l1 * sin))), end: add(a, mul(dir, dist)), side }
}

/** Turns one direction into another along the shortest arc. */
function turnTo(a, b, t) {
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(a, b))))
  if (angle < 1e-3) return a
  const s = Math.sin(angle)
  return s < 1e-3 ? norm(lerp(a, b, t)) : add(mul(a, Math.sin((1 - t) * angle) / s), mul(b, Math.sin(t * angle) / s))
}

/**
 * Reaches for a fixed point, or swings from one to another: { from, to, k, poleTo }. A swing
 * turns both bones at the joints, so a curl draws an arc and the elbow stays where it is.
 */
function limb(a, target, l1, l2, pole) {
  if (!target.from) return reach(a, target, l1, l2, pole)
  const p = reach(a, target.from, l1, l2, pole)
  const q = reach(a, target.to, l1, l2, target.poleTo ?? pole)
  const joint = add(a, mul(turnTo(norm(sub(p.joint, a)), norm(sub(q.joint, a)), target.k), l1))
  const end = add(joint, mul(turnTo(norm(sub(p.end, p.joint)), norm(sub(q.end, q.joint)), target.k), l2))
  const dir = norm(sub(end, a))
  const side = sub(sub(joint, a), mul(dir, dot(sub(joint, a), dir)))
  return { joint, end, side: len(side) < 0.02 ? norm(lerp(p.side, q.side, target.k)) : norm(side) }
}

/** The same for the other side of the body. */
const mirror = (t) => (t.from ? { ...t, from: flip(t.from), to: flip(t.to), poleTo: t.poleTo && flip(t.poleTo) } : flip(t))
const pair = (v) => (Array.isArray(v) && typeof v[0] !== 'number' ? v : [v, mirror(v)])

export class Figure {
  /** hip: middle of the pelvis; tilt: degrees forward from upright (-90 lies on the back). */
  constructor(hip, tilt = 0, { roll = 0, turn = 0, muscles = [], bend = 0, shrug = 0 } = {}) {
    this.shapes = []
    /** Shoulders pulled up, in metres. */
    this.shrug = shrug
    this.hot = new Set(muscles)
    this.hip = hip
    const t = rad(tilt)
    this.u = [0, Math.cos(t), Math.sin(t)]
    this.lat = [1, 0, 0]
    if (roll) {
      // Lean to the side, around the axis the figure looks along.
      const r = rad(roll)
      this.u = norm(add(mul(this.u, Math.cos(r)), mul(this.lat, Math.sin(r))))
      this.lat = norm(cross(this.u, cross([1, 0, 0], [0, Math.cos(t), Math.sin(t)])))
    }
    this.f = cross(this.lat, this.u)
    this.hipLat = this.lat
    if (turn) {
      // Shoulders turned against the pelvis.
      const r = rad(turn)
      this.lat = add(mul(this.lat, Math.cos(r)), mul(this.f, Math.sin(r)))
      this.f = cross(this.lat, this.u)
    }
    // A rounded back: the upper half tips further forward than the lower one.
    this.mid = add(hip, mul(this.u, 0.2))
    this.hipU = this.u
    this.hipF = cross(this.hipLat, this.u)
    if (bend) {
      const r = rad(bend)
      const u = add(mul(this.u, Math.cos(r)), mul(this.f, Math.sin(r)))
      this.u = norm(u)
      this.f = cross(this.lat, this.u)
    }
  }
  /** A point on the upper body: up the spine from the pelvis, to the front, to the side. */
  at(up, front = 0, side = 0) {
    return add(add(add(this.mid, mul(this.u, up - 0.2)), mul(this.f, front)), mul(this.lat, side))
  }
  body(a, b, ra, rb = ra, color = SKIN) {
    this.shapes.push({ kind: 'cone', a, b, ra, rb, color, body: true })
  }
  muscle(name, a, b, ra, rb = ra) {
    // The colour wins over the skin it lies on, so it stays clear at the size of a thumbnail.
    if (this.hot.has(name)) this.shapes.push({ kind: 'cone', a, b, ra: ra + 0.004, rb: rb + 0.004, color: HOT, body: true, weight: 9 })
  }
  torso({ look = 0 } = {}) {
    const { hip, mid, hipLat, hipF, hipU } = this
    const low = (up, front = 0, side = 0) => add(add(add(hip, mul(hipU, up)), mul(hipF, front)), mul(hipLat, side))
    this.body(low(0.01, 0, -0.055), low(0.01, 0, 0.055), 0.103)
    this.body(low(0.03), mid, 0.112, 0.118)
    this.body(mid, this.at(0.31), 0.118, 0.13)
    this.body(this.at(0.335, 0, -0.085), this.at(0.335, 0, 0.085), 0.125)
    this.body(this.at(0.42), this.at(0.55, 0.01), 0.052, 0.046)
    const l = rad(look)
    const dir = add(mul(this.u, Math.cos(l)), mul(this.f, Math.sin(l)))
    const head = add(this.at(0.5, 0.012), mul(dir, 0.125))
    this.body(add(head, mul(dir, -0.012)), add(head, mul(dir, 0.028)), 0.108, 0.104)
    this.head = head
    for (const s of [-1, 1]) {
      this.muscle('chest', this.at(0.37, 0.07, s * 0.06), this.at(0.355, 0.055, s * 0.125), 0.083, 0.072)
      this.muscle('lats', this.at(0.18, -0.045, s * 0.07), this.at(0.36, -0.05, s * 0.115), 0.085, 0.09)
      this.muscle('midBack', this.at(0.25, -0.06, s * 0.045), this.at(0.4, -0.05, s * 0.07), 0.08, 0.086)
      this.muscle('traps', this.at(0.51, -0.03, s * 0.03), this.at(0.42 + this.shrug, -0.035, s * 0.14), 0.05, 0.062)
      this.muscle('lowerBack', low(0.05, -0.055, s * 0.035), low(0.21, -0.055, s * 0.04), 0.07, 0.072)
      this.muscle('glutes', low(0.0, -0.055, s * 0.065), low(0.02, -0.06, s * 0.07), 0.104)
    }
    this.muscle('abs', low(0.05, 0.05), this.at(0.24, 0.056), 0.078, 0.082)
    return this
  }
  /** Hands reach for a point (mirrored) or for [right, left]; elbows point to `pole`. */
  arms(hands, pole = [0.3, -1, -0.4], { hand = true } = {}) {
    const [r, l] = pair(hands)
    const [pr, pl] = pair(pole)
    this.elbows = []
    this.hands = [
      [r, pr, 1],
      [l, pl, -1],
    ].map(([target, p, s]) => {
      const a = this.at(0.4 + this.shrug, 0, s * 0.19)
      const { joint, end, side } = limb(a, target, UPPER, FORE, p)
      this.elbows.push(joint)
      const out = mul(side, -1)
      this.body(this.at(0.38 + this.shrug * 0.6, 0, s * 0.12), a, 0.085, 0.072)
      this.body(a, joint, 0.063, 0.052)
      this.body(joint, end, 0.052, 0.04)
      if (hand) this.body(end, add(end, mul(norm(sub(end, joint)), 0.03)), 0.05, 0.046)
      const along = (t, off) => add(lerp(a, joint, t), mul(out, off))
      this.muscle('shoulders', a, lerp(a, joint, 0.28), 0.09, 0.07)
      this.muscle('biceps', along(0.3, 0.022), along(0.82, 0.02), 0.056, 0.05)
      this.muscle('triceps', along(0.22, -0.022), along(0.85, -0.018), 0.058, 0.048)
      this.muscle('forearms', lerp(joint, end, 0.08), lerp(joint, end, 0.75), 0.06, 0.047)
      return end
    })
    return this
  }
  /** Ankles reach for a point (mirrored) or for [right, left]; knees point to `pole`. */
  legs(ankles, pole = [0.15, 0, 1], { toes = [0.12, -0.12, 1] } = {}) {
    const [r, l] = pair(ankles)
    const [pr, pl] = pair(pole)
    const [tr, tl] = pair(toes)
    this.knees = []
    this.feet = [
      [r, pr, tr, 1],
      [l, pl, tl, -1],
    ].map(([target, p, toe, s]) => {
      const a = add(this.hip, mul(this.hipLat, s * 0.095))
      const { joint, end, side } = limb(a, target, THIGH, SHIN, p)
      this.knees.push(joint)
      this.body(a, joint, 0.092, 0.064)
      this.body(joint, end, 0.063, 0.043)
      const dir = norm(toe)
      this.body(add(end, mul(dir, -0.02)), add(end, mul(dir, 0.13)), 0.046, 0.038)
      const on = (t, off, x = 0) => add(add(lerp(a, joint, t), mul(side, off)), mul(this.hipLat, s * x))
      const calf = (t, off) => add(lerp(joint, end, t), mul(side, off))
      this.muscle('quads', on(0.2, 0.03), on(0.86, 0.018), 0.083, 0.062)
      this.muscle('hamstrings', on(0.2, -0.032), on(0.88, -0.016), 0.08, 0.06)
      this.muscle('calves', calf(0.12, -0.02), calf(0.55, -0.018), 0.059, 0.046)
      this.muscle('abductors', on(0.05, 0, 0.035), on(0.6, 0, 0.022), 0.085, 0.066)
      this.muscle('adductors', on(0.1, 0, -0.035), on(0.75, 0, -0.022), 0.083, 0.062)
      return end
    })
    return this
  }
}

// ---- Equipment -----------------------------------------------------------------------------

export const rod = (a, b, r = 0.016, color = METAL, more = {}) => ({ kind: 'rod', a, b, ra: r, color, ...more })
export const tube = (a, b, r = 0.012, color = METAL, more = {}) => ({ kind: 'cone', a, b, ra: r, rb: r, color, ...more })

/** A rounded block; tilt turns it around the x axis, turn around the y axis. */
export function block(c, size, { tilt = 0, turn = 0, color = PAD, round = 0.03, ...more } = {}) {
  const t = rad(tilt)
  const q = rad(turn)
  const x = [Math.cos(q), 0, -Math.sin(q)]
  const z0 = [Math.sin(q), 0, Math.cos(q)]
  const y = add(mul([0, 1, 0], Math.cos(t)), mul(z0, Math.sin(t)))
  const z = add(mul(z0, Math.cos(t)), mul([0, 1, 0], -Math.sin(t)))
  return { kind: 'box', c, size, axes: [x, y, z], round: Math.min(round, ...size), color, ...more }
}

export function barbell(c, { half = 0.47, r = 0.165, axis = [1, 0, 0], inner = 0.36 } = {}) {
  const w = norm(axis)
  const p = (k) => add(c, mul(w, k))
  return [
    rod(p(-half), p(half), 0.017),
    ...[-1, 1].flatMap((s) => [rod(p(s * inner), p(s * (inner + 0.05)), r, PLATE), rod(p(s * (inner + 0.05)), p(s * (inner + 0.085)), r * 0.7, '#4a3f86')]),
  ]
}

/** The SZ bar: short, with small plates and a kink where the hands go. */
export function ezbar(c, half = 0.3) {
  const p = (x, y = 0) => add(c, [x, y, 0])
  const pts = [p(-half), p(-0.18), p(-0.1, 0.03), p(0, -0.005), p(0.1, 0.03), p(0.18), p(half)]
  return [
    ...pts.slice(1).map((q, i) => tube(pts[i], q, 0.017)),
    ...[-1, 1].map((s) => rod(p(s * (half - 0.07)), p(s * (half - 0.01)), 0.105, PLATE)),
  ]
}

export function dumbbell(c, axis = [1, 0, 0], { size = 1 } = {}) {
  const w = norm(axis)
  const p = (k) => add(c, mul(w, k * size))
  return [rod(p(-0.1), p(0.1), 0.02), ...[-1, 1].map((s) => rod(p(s * 0.062), p(s * 0.135), 0.074 * size, PLATE))]
}

/** A bench: the top surface passes under `c`, tilted like the back that lies on it. */
export function bench(c, length = 1.15, { tilt = 0, width = 0.15, legs = true } = {}) {
  const t = rad(tilt)
  const z = [0, -Math.sin(t), Math.cos(t)]
  const out = [block(c, [width, 0.035, length / 2], { tilt })]
  if (legs)
    for (const s of [-1, 1]) {
      const e = add(c, mul(z, s * (length / 2 - 0.13)))
      out.push(rod([0, e[1] - 0.03, e[2]], [0, 0.02, e[2]], 0.026), rod([-0.13, 0.02, e[2]], [0.13, 0.02, e[2]], 0.022))
    }
  return out
}

/** Seat and back rest of a machine or an upright bench. */
export function seat(hip, { tilt = 0, back = true, post = true, high = 0.3 } = {}) {
  const t = rad(tilt)
  const out = [block([0, hip[1] - 0.135, hip[2] + 0.06], [0.16, 0.035, 0.18])]
  if (back) {
    const u = [0, Math.cos(t), Math.sin(t)]
    const f = [0, -Math.sin(t), Math.cos(t)]
    out.push(block(add(add(hip, mul(u, high - 0.02)), mul(f, -0.165)), [0.155, high, 0.035], { tilt: tilt }))
  }
  if (post) out.push(rod([0, hip[1] - 0.16, hip[2] + 0.02], [0, 0.02, hip[2] + 0.02], 0.03), rod([-0.17, 0.02, hip[2] + 0.02], [0.17, 0.02, hip[2] + 0.02], 0.024))
  return out
}

/** A cable from its pulley to a handle; the tower may run out of the picture. */
export function cable(from, to, { tower = true, x = from[0] } = {}) {
  const out = [tube(from, to, 0.009, '#efeaff', { loose: true }), rod(add(from, [-0.022, 0, 0]), add(from, [0.022, 0, 0]), 0.05, PLATE, { loose: true })]
  if (tower) out.push(block([x, 1.0, from[2] + Math.sign(from[2] || 1) * 0.07], [0.055, 1.0, 0.045], { color: METAL, round: 0.02, loose: true }))
  return out
}

export const band = (...pts) => pts.slice(1).map((q, i) => tube(pts[i], q, 0.017, BAND))

/** The two uprights of a multipress with its bar. */
export function smith(c) {
  return [
    ...barbell(c, { half: 0.44, inner: 0.3, r: 0.13 }),
    ...[-1, 1].map((s) => block([s * 0.44, 0.95, c[2]], [0.028, 0.95, 0.028], { color: METAL, round: 0.012, loose: true })),
  ]
}
export { add, lerp, mul, norm, sub, cross }
