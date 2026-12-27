// Puts the athlete's bones where a pose wants them. A pose says where hips, hands and feet are
// and which way the joints point; this file bends arms and legs to reach them, lifts the
// shoulder blades, turns the forearms and closes the hands around what they hold.

import { add, cross, dot, len, lerp, mul, norm, sub } from './vec.js'
import type { Stance, Vec } from './poses.js'

/** The athlete at rest, from scripts/build-body.mjs. */
export interface Rest {
  bones: string[]
  joints: Record<string, Vec>
  tips: Record<string, Vec>
  /** Thickness of the shoe's sole. */
  sole: number
}

/** A rotation as its three columns. */
type Turn = [Vec, Vec, Vec]

const rad = (d: number) => (d * Math.PI) / 180
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const at = (r: Turn, p: Vec): Vec => add(add(mul(r[0], p[0]), mul(r[1], p[1])), mul(r[2], p[2]))
const times = (a: Turn, b: Turn): Turn => [at(a, b[0]), at(a, b[1]), at(a, b[2])]
const back = (r: Turn): Turn => [0, 1, 2].map((i) => [r[0][i], r[1][i], r[2][i]]) as Turn
const perp = (d: Vec, to: Vec): Vec => sub(d, mul(to, dot(d, to)))
/** Along `y`, with `z` as close as it gets. */
const frame = (y: Vec, z: Vec): Turn => {
  const front = norm(perp(z, y))
  return [cross(y, front), y, front]
}
const spin = (axis: Vec, angle: number): Turn => {
  const [x, y, z] = axis
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const k = 1 - c
  return [
    [c + x * x * k, y * x * k + z * s, z * x * k - y * s],
    [x * y * k - z * s, c + y * y * k, z * y * k + x * s],
    [x * z * k + y * s, y * z * k - x * s, c + z * z * k],
  ]
}
/** The shortest turn from one direction to another. */
const swing = (a: Vec, b: Vec): Turn => {
  const axis = cross(a, b)
  const s = len(axis)
  return s < 1e-6 ? spin([1, 0, 0], 0) : spin(mul(axis, 1 / s), Math.atan2(s, dot(a, b)))
}
/** A share of a turn. */
const share = (r: Turn, t: number): Turn => {
  const cos = clamp((r[0][0] + r[1][1] + r[2][2] - 1) / 2, -1, 1)
  const angle = Math.acos(cos)
  if (angle < 1e-4) return r
  const axis: Vec = [r[1][2] - r[2][1], r[2][0] - r[0][2], r[0][1] - r[1][0]]
  return len(axis) < 1e-6 ? r : spin(norm(axis), angle * t)
}
const between = (a: Turn, b: Turn, t: number): Turn => times(share(times(b, back(a)), t), a)
/** How far `r` turns around `axis`, leaving out any tilt. */
const twist = (r: Turn, axis: Vec): number => {
  const ref = norm(perp(Math.abs(axis[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], axis))
  const to = at(times(swing(at(r, axis), axis), r), ref)
  return Math.atan2(dot(cross(ref, to), axis), dot(ref, to))
}

/** Two bones from `a` to `b`, the joint towards `pole`. */
function hinge(a: Vec, b: Vec, l1: number, l2: number, pole: Vec) {
  const d = sub(b, a)
  const dist = clamp(len(d), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995)
  const dir = norm(d)
  let side = perp(pole, dir)
  side = len(side) < 1e-4 ? norm(cross(dir, [1, 0, 0])) : norm(side)
  const cos = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
  return { joint: add(a, add(mul(dir, l1 * cos), mul(side, l1 * Math.sqrt(Math.max(0, 1 - cos * cos))))), end: add(a, mul(dir, dist)), side }
}

/** Degrees the three joints of each finger bend when the hand holds nothing. */
const LOOSE = [18, 26, 16]
const FLAT = [-6, 4, 2]
/** Where the three bones of the thumb point around a bar: out from the wrist, to the thumb's side, to the palm. */
const THUMB = {
  grip: [[0.022, 0.013, 0.018], [0.014, -0.004, 0.034], [0.018, -0.014, 0.016]],
  loose: [[0.021, 0.018, 0.012], [0.032, 0.006, 0.014], [0.024, -0.003, 0.013]],
  flat: [[0.022, 0.024, 0.003], [0.034, 0.012, 0.002], [0.027, 0.004, 0.001]],
} as const
/** The middle of what the hand holds: towards the palm and out from the wrist. */
const HOLD = { out: 0.088, palm: 0.03 }
/** From the middle of a bar to the bones of the fingers around it. */
const AROUND = 0.0225
/** The same for a hand that lies on something. */
const REST = { out: 0.06, palm: 0.016 }

export function skeleton(rest: Rest) {
  const { joints: J, bones } = rest
  const number = new Map(bones.map((b, i) => [b, i]))
  const out = new Float32Array(bones.length * 12)
  const set = (bone: string, r: Turn, to: Vec, from: Vec = J[bone]) => {
    const t = sub(to, at(r, from))
    const i = number.get(bone)! * 12
    for (let k = 0; k < 3; k++) out.set([r[0][k], r[1][k], r[2][k], t[k]], i + k * 4)
  }

  const sides = (['L', 'R'] as const).map((s) => {
    const j = (b: string) => J[`${b}.${s}`]
    const arm = norm(sub(j('lowerarm01'), j('upperarm01')))
    const fore = norm(sub(j('wrist'), j('lowerarm01')))
    const crease = norm(perp(fore, arm))
    const elbow = cross(arm, crease)
    const knuckles = mul([2, 3, 4, 5].reduce<Vec>((p, f) => add(p, j(`finger${f}-1`)), [0, 0, 0]), 0.25)
    const reach = norm(sub(knuckles, j('wrist')))
    const thumbward = norm(perp(sub(j('finger2-1'), j('finger5-1')), reach))
    const flat = cross(reach, thumbward)
    const palm = mul(flat, Math.sign(dot(sub(rest.tips[`finger1-3.${s}`], j('wrist')), flat)) || 1)
    const thigh = norm(sub(j('lowerleg01'), j('upperleg01')))
    const shin = norm(sub(j('foot'), j('lowerleg01')))
    const knee = norm(perp([0, 0, 1], thigh))
    /** How far each bone of the four fingers turns, seen from the side of the hand. */
    const fingers = [2, 3, 4, 5].map((f) => {
      const across = (v: Vec) => [dot(v, reach), dot(v, palm)]
      let [x, y] = across(sub(j(`finger${f}-1`), j('wrist')))
      let before = 0
      const grip = [1, 2, 3].map((k) => {
        const [u, v] = across(sub(k < 3 ? j(`finger${f}-${k + 1}`) : rest.tips[`finger${f}-3.${s}`], j(`finger${f}-${k}`)))
        // each bone lies against the bar: a line past its middle, `AROUND` away
        const [cx, cy] = [HOLD.out - x, HOLD.palm - y]
        let to = Math.atan2(cy, cx) - Math.asin(Math.min(1, AROUND / Math.hypot(cx, cy)))
        while (to < before - 1) to += 2 * Math.PI
        to = clamp(to, before, before + rad(100))
        before = to
        x += Math.hypot(u, v) * Math.cos(to)
        y += Math.hypot(u, v) * Math.sin(to)
        return to - Math.atan2(v, u)
      })
      const sum = (list: number[]) => list.map((_, i) => rad(list.slice(0, i + 1).reduce((a, d) => a + d, 0)))
      const out = sub(j(`finger${f}-2`), j(`finger${f}-1`))
      return { grip, loose: sum(LOOSE), flat: sum(FLAT), spread: Math.atan2(dot(out, thumbward), dot(out, reach)) }
    })
    const thumb = [1, 2, 3].map((k) => norm(sub(k < 3 ? j(`finger1-${k + 1}`) : rest.tips[`finger1-3.${s}`], j(`finger1-${k}`))))
    const toes = norm([0, -0.12, 1])
    return {
      s,
      sign: s === 'L' ? 1 : -1,
      j,
      arm,
      fore,
      upper: len(sub(j('lowerarm01'), j('upperarm01'))),
      lower: len(sub(j('wrist'), j('lowerarm01'))),
      armRest: back(frame(arm, crease)),
      foreRest: back(frame(fore, cross(elbow, fore))),
      reach,
      thumbward,
      palm,
      handed: Math.sign(dot(palm, flat)) || 1,
      handRest: back([reach, thumbward, palm]),
      hold: add(mul(reach, HOLD.out), mul(palm, HOLD.palm)),
      rest: add(mul(reach, REST.out), mul(palm, REST.palm)),
      thigh,
      thighLength: len(sub(j('lowerleg01'), j('upperleg01'))),
      shinLength: len(sub(j('foot'), j('lowerleg01'))),
      thighRest: back(frame(thigh, knee)),
      shinRest: back(frame(shin, cross(cross(thigh, knee), shin))),
      footRest: back(frame(toes, norm(perp([0, 1, 0], toes)))),
      fingers,
      thumb,
    }
  })

  /** The bones of a pose: three rows of four numbers each. */
  return (pose: Stance): Float32Array => {
    const hips: Turn = [pose.hipLat, pose.hipU, pose.hipF]
    const chest: Turn = [pose.lat, pose.u, pose.f]
    // the hips' joints lie a little in front of the line the body is thought around
    const root = add(pose.hip, mul(pose.hipF, -0.014))
    set('root', hips, root, [0, 0, 0])
    let before = hips
    let from = root
    let last: Vec = [0, 0, 0]
    const follow = (bone: string, r: Turn) => {
      from = add(from, at(before, sub(J[bone], last)))
      last = J[bone]
      before = r
      set(bone, r, from)
    }
    const SPINE: [string, number][] = [['spine05', 0.12], ['spine04', 0.36], ['spine03', 0.62], ['spine02', 0.86], ['spine01', 1]]
    for (const [b, t] of SPINE) follow(b, between(hips, chest, t))
    const top = { at: from, last }
    const head = times(spin(pose.lat, rad(pose.look)), chest)
    follow('neck01', between(chest, head, 0.3))
    follow('neck02', between(chest, head, 0.65))
    follow('head', head)

    sides.forEach((b, i) => {
      const { j, s, sign } = b
      const hand = pose.hands[i]
      // ---- shoulder blade: rises with the arm, comes forward in a reach and back in a row
      const guess = norm(sub(hand.elbow, hand.shoulder))
      const lift = rad(27) * smooth(-0.35, 1, dot(guess, pose.u)) + Math.asin(clamp(pose.shrug / 0.17))
      const ahead = rad(13) * dot(guess, pose.f)
      const blade = times(times(spin(mul(pose.f, sign), lift), spin(mul(pose.u, -sign), ahead)), chest)
      const collar = add(top.at, at(chest, sub(j('clavicle'), top.last)))
      const shoulder = add(collar, at(blade, sub(j('upperarm01'), j('clavicle'))))
      set(`clavicle.${s}`, blade, collar)

      // ---- arm: the wrist depends on how the hand lies, the hand on where the forearm comes from
      const pole = sub(hand.elbow, lerp(hand.shoulder, hand.at, 0.5))
      let fore = norm(sub(hand.at, hand.elbow))
      let grip: Turn = b.handRest
      let limb = hinge(shoulder, sub(hand.at, mul(fore, 0.08)), b.upper, b.lower, pole)
      for (let n = 0; n < 4; n++) {
        let across: Vec
        let reach: Vec
        if (hand.flat) {
          reach = norm(perp(hand.flat.fingers, hand.flat.palm))
          across = mul(cross(hand.flat.palm, reach), b.handed)
        } else {
          // a wrist only gives so much: a bar too much in line with the forearm is held at a slant
          const tilt = dot(hand.thumb, fore)
          across = norm(sub(hand.thumb, mul(fore, tilt - clamp(tilt, -0.5, 0.5))))
          reach = norm(perp(fore, across))
        }
        grip = [reach, across, mul(cross(reach, across), b.handed)]
        const turned = times(grip, b.handRest)
        limb = hinge(shoulder, sub(hand.at, at(turned, hand.flat ? b.rest : b.hold)), b.upper, b.lower, pole)
        fore = norm(sub(limb.end, limb.joint))
      }
      const held = times(grip, b.handRest)
      const upper = norm(sub(limb.joint, shoulder))
      const crease = mul(norm(perp(limb.side, upper)), -1)
      const full = times(frame(upper, crease), b.armRest)
      const swung = times(swing(at(blade, b.arm), upper), blade)
      const roll = twist(times(full, back(swung)), upper)
      set(`shoulder01.${s}`, between(blade, swung, 0.3), shoulder, j('upperarm01'))
      set(`upperarm01.${s}`, times(spin(upper, roll * 0.45), swung), shoulder)
      set(`upperarm02.${s}`, times(spin(upper, roll * 0.95), swung), shoulder, j('upperarm01'))
      const elbow = cross(upper, crease)
      const straight = times(frame(fore, cross(elbow, fore)), b.foreRest)
      const turn = twist(times(held, back(straight)), fore)
      set(`lowerarm01.${s}`, times(spin(fore, turn * 0.3), straight), limb.joint)
      set(`lowerarm02.${s}`, times(spin(fore, turn * 0.72), straight), limb.joint, j('lowerarm01'))
      set(`wrist.${s}`, held, limb.end)

      const use = hand.flat ? 'flat' : hand.holds ? 'grip' : 'loose'
      const curl = cross(b.reach, b.palm)
      const chain = (f: number, turns: Turn[]) => {
        let r = held
        let p = limb.end
        let q = j('wrist')
        turns.forEach((t, k) => {
          const bone = `finger${f}-${k + 1}`
          p = add(p, at(r, sub(j(bone), q)))
          q = j(bone)
          r = times(held, t)
          set(`${bone}.${s}`, r, p)
        })
      }
      b.fingers.forEach((finger, n) => {
        // the fingers close up beside each other
        const gather = spin(b.palm, -b.handed * finger.spread * { grip: 0.92, loose: 0.55, flat: 0.25 }[use])
        chain(n + 2, finger[use].map((angle) => times(spin(curl, angle), gather)))
      })
      chain(1, THUMB[use].map(([out, side, palm], k) => swing(b.thumb[k], norm(add(add(mul(b.reach, out), mul(b.thumbward, side)), mul(b.palm, palm))))))

      // ---- leg
      const foot = pose.feet[i]
      const hipJoint = add(root, at(hips, j('upperleg01')))
      const sole = norm(perp(sub(foot.knee, foot.at), foot.toes))
      const ankle = add(foot.at, mul(sole, 0.0075 + rest.sole))
      const leg = hinge(hipJoint, ankle, b.thighLength, b.shinLength, sub(foot.knee, lerp(hipJoint, ankle, 0.5)))
      const thigh = norm(sub(leg.joint, hipJoint))
      const front = norm(perp(leg.side, thigh))
      const thighTurn = times(frame(thigh, front), b.thighRest)
      set(`upperleg01.${s}`, between(hips, thighTurn, 0.6), hipJoint)
      set(`upperleg02.${s}`, thighTurn, hipJoint, j('upperleg01'))
      const shin = norm(sub(leg.end, leg.joint))
      const shinTurn = times(frame(shin, cross(cross(thigh, front), shin)), b.shinRest)
      const footTurn = times(frame(foot.toes, sole), b.footRest)
      set(`lowerleg01.${s}`, shinTurn, leg.joint)
      set(`lowerleg02.${s}`, times(spin(shin, twist(times(footTurn, back(shinTurn)), shin) * 0.4), shinTurn), leg.joint, j('lowerleg01'))
      set(`foot.${s}`, footTurn, leg.end)
      // on the ball of the foot the toes stay on the ground
      const ball = add(leg.end, at(footTurn, sub(j('toe'), j('foot'))))
      const steep = Math.asin(clamp(-foot.toes[1], -1, 1)) - rad(7)
      const bend = clamp(steep, 0, rad(62)) * (foot.tiptoe ? 1 : 0)
      set(`toe.${s}`, times(spin(norm(cross(foot.toes, sole)), bend), footTurn), ball)
    })
    return out
  }
}
