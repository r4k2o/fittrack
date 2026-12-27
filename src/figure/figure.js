// How the athlete stands: a torso, a head and four limbs that reach for given points. Lengths
// are metres, x is left and right, y up, and he faces +z. Only the lines the body is thought
// around are here; skeleton.ts puts the real body on them.

import { add, cross, dot, len, lerp, mul, norm, sub } from './vec.js'

const UPPER = 0.28
const FORE = 0.26
const THIGH = 0.4
const SHIN = 0.4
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
  return { joint: add(a, add(mul(dir, l1 * cos), mul(side, l1 * sin))), end: add(a, mul(dir, dist)) }
}

/** Turns one direction into another along the shortest arc. */
export function turnTo(a, b, t) {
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
  return { joint, end: add(joint, mul(turnTo(norm(sub(p.end, p.joint)), norm(sub(q.end, q.joint)), target.k), l2)) }
}

/** The same for the other side of the body. */
const mirror = (t) => (t.from ? { ...t, from: flip(t.from), to: flip(t.to), poleTo: t.poleTo && flip(t.poleTo) } : flip(t))
const pair = (v) => (Array.isArray(v) && typeof v[0] !== 'number' ? v : [v, mirror(v)])
const lying = (v) => (!v ? [] : Array.isArray(v) ? v : [v, { palm: flip(v.palm), fingers: flip(v.fingers) }])

export class Figure {
  /** hip: middle of the pelvis; tilt: degrees forward from upright (-90 lies on the back). */
  constructor(hip, tilt = 0, { roll = 0, turn = 0, bend = 0, shrug = 0 } = {}) {
    /** Shoulders pulled up, in metres. */
    this.shrug = shrug
    this.look = 0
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
  /** Degrees the head tips forward. */
  head(look) {
    this.look = look
    const l = rad(look)
    this.skull = add(this.at(0.5, 0.03), mul(add(mul(this.u, Math.cos(l)), mul(this.f, Math.sin(l))), 0.14))
    return this
  }
  /**
   * Hands reach for a point (mirrored) or for [right, left]; elbows point to `pole`.
   * `thumb`: where the thumbs point along what is held, 'in' (overhand), 'out' (underhand), 'up'
   * or a direction; by default overhand on a bar and thumbs forward on a handle. `flat` lays the
   * hand down.
   */
  arms(hands, pole = [0.3, -1, -0.4], { thumb, flat } = {}) {
    const [r, l] = pair(hands)
    const [pr, pl] = pair(pole)
    const thumbs = !Array.isArray(thumb) ? [thumb, thumb] : typeof thumb[0] === 'number' ? [thumb, flip(thumb)] : thumb
    this.grip = thumbs.map((t, i) => ({ thumb: t, flat: lying(flat)[i] }))
    this.elbows = []
    this.shoulders = []
    this.hands = [
      [r, pr, 1],
      [l, pl, -1],
    ].map(([target, p, s]) => {
      const a = this.at(0.4 + this.shrug, 0, s * 0.19)
      const { joint, end } = limb(a, target, UPPER, FORE, p)
      this.shoulders.push(a)
      this.elbows.push(joint)
      return end
    })
    return this
  }
  /** Ankles reach for a point (mirrored) or for [right, left]; knees point to `pole`. */
  legs(ankles, pole = [0.15, 0, 1], { toes = [0.12, -0.12, 1], tiptoe = false } = {}) {
    const [r, l] = pair(ankles)
    const [pr, pl] = pair(pole)
    this.toes = pair(toes).map(norm)
    this.tiptoe = Array.isArray(tiptoe) ? tiptoe : [tiptoe, tiptoe]
    this.knees = []
    this.feet = [
      [r, pr, 1],
      [l, pl, -1],
    ].map(([target, p, s]) => {
      const { joint, end } = limb(add(this.hip, mul(this.hipLat, s * 0.095)), target, THIGH, SHIN, p)
      this.knees.push(joint)
      return end
    })
    return this
  }

  /** Everything skeleton.ts needs. The hands close around what `shapes` puts into them. */
  stance(shapes) {
    const { hip, hipLat, hipU, hipF, lat, u, f, look, shrug } = this
    const hands = this.hands.map((at, i) => {
      const { thumb, flat } = this.grip[i]
      const elbow = this.elbows[i]
      const base = { shoulder: this.shoulders[i], elbow, at, flat: null, holds: false, thumb: lat }
      if (flat) return { ...base, flat }
      const out = mul(lat, i ? -1 : 1)
      const fore = norm(sub(at, elbow))
      // thumbs forward when the arm hangs, up when it points ahead, back when it points up
      const natural = add(cross(fore, lat), mul(add(f, u), 0.3))
      const bar = held(at, shapes)
      const want = Array.isArray(thumb) ? thumb : { in: mul(out, -1), out, up: u }[thumb] ?? (bar && Math.abs(dot(bar, lat)) > 0.7 ? mul(out, -1) : natural)
      return bar ? { ...base, holds: true, thumb: dot(bar, want) < 0 ? mul(bar, -1) : bar } : { ...base, thumb: norm(want) }
    })
    const feet = this.feet.map((at, i) => ({ at, knee: this.knees[i], toes: this.toes[i], tiptoe: this.tiptoe[i] }))
    return { hip, hipLat, hipU, hipF, lat, u, f, look, shrug, hands, feet }
  }
}

/** Which way the bar or handle runs that goes through this hand. */
function held(hand, shapes) {
  let best = null
  let near = 0.045
  for (const s of shapes) {
    if (!s.grip) continue
    const ab = sub(s.b, s.a)
    const t = Math.min(1, Math.max(0, dot(sub(hand, s.a), ab) / dot(ab, ab)))
    const d = len(sub(hand, add(s.a, mul(ab, t))))
    if (d < near) [near, best] = [d, norm(ab)]
  }
  return best
}
