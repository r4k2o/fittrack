// One scene per exercise: the pose, what the hands hold, the trained muscle in colour and
// the side it is best seen from. Exercises that share a movement share its function.
//
// Every scene also knows how it moves. `K` runs from 0 to 1 between the two ends of the
// movement; without it the scene is the picture (scripts/build-exercise-icons.mjs).
// `mv(a, b)` goes from the pictured value to the other end. Where the picture shows the
// middle of the movement, `mv(picture, a, b)` names both ends. `swing` does the same for a
// hand or an ankle that turns around its elbow or knee.

import { add, BAND, band, barbell, bench, block, cable, dumbbell, ezbar, Figure, HOT, lerp, METAL, mul, norm, PAD, PLATE, rod, seat, smith, tube } from './figure.js'

let K = null

const mix = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : a.map((v, i) => mix(v, b[i], t)))
const mv = (picture, a, b) => (K == null ? picture : b === undefined ? mix(picture, a, K) : mix(a, b, K))
const swing = (from, to, poleTo) => (K == null ? from : { from, to, k: K, poleTo })
/** For pictures from the middle of the movement. */
const swing3 = (picture, from, to, poleTo) => (K == null ? picture : { from, to, k: K, poleTo })
/** Only while moving; the picture keeps its own value. */
const moving = (picture, make) => (K == null ? picture : make(K))
/** 0 at both ends, 1 half way: lifts a foot over the floor. */
const hop = () => (K == null ? 0 : Math.sin(Math.PI * K))
const rad = (d) => (d * Math.PI) / 180
/** The pelvis when the point `up` the spine rests on `at`. */
const hipFor = (at, up, tilt) => [at[0], at[1] - up * Math.cos(rad(tilt)), at[2] - up * Math.sin(rad(tilt))]
/** A straight body from the ankles, with the shoulders at this height: pelvis and tilt. */
const plankAt = (ankle, height) => {
  const a = Math.asin((height - ankle[1]) / 1.19)
  return { hip: [0, ankle[1] + 0.79 * Math.sin(a), ankle[2] + 0.79 * Math.cos(a)], tilt: 90 - (a * 180) / Math.PI }
}

const X = [1, 0, 0]
const Y = [0, 1, 0]
const Z = [0, 0, 1]
const STAND = [0, 0.855, 0]
const FEET = [0.11, 0.06, 0]
const mid = (h) => lerp(h[0], h[1], 0.5)
const both = (hands, make) => hands.flatMap((h, i) => make(h, i ? -1 : 1))
const dumbbells = (hands, axis = X, o) => both(hands, (h) => dumbbell(h, axis, o))
/** A short straight or V-shaped handle between two hands. */
const handle = (hands, over = 0.07, r = 0.02) => {
  const [a, b] = hands
  const w = mul([a[0] - b[0], a[1] - b[1], a[2] - b[2]], over / Math.max(0.05, Math.abs(a[0] - b[0])))
  return rod(add(a, w), add(b, mul(w, -1)), r)
}
const rope = (from, hands) => both(hands, (h) => [tube(from, h, 0.014, '#efeaff'), { kind: 'cone', a: add(h, [0, -0.02, 0]), b: add(h, [0, -0.065, 0]), ra: 0.028, rb: 0.03, color: PLATE }])
const scene = (fig, props = [], view = {}) => ({ shapes: [...fig.shapes, ...props.flat(3)], ...view })
const uprights = (x, z, h, color = METAL) => [-1, 1].map((s) => rod([s * x, 0, z], [s * x, h, z], 0.026, color))

/** Standing arm and shoulder work: from the knees up, so the arms stay readable. */
const CLOSE = { crop: 0.5 }

// ---- Squats and lunges -----------------------------------------------------------------------

function squat(m, load, view = {}) {
  const tilt = mv({ front: 18, goblet: 20, hands: 36, smith: 24, box: 34 }[load] ?? 33, 3)
  const f = new Figure(mv([0, 0.47, load === 'smith' ? -0.17 : -0.24], [0, 0.835, -0.01]), tilt, { muscles: m }).torso({ look: -tilt * 0.6 })
  const props = []
  if (load === 'front') {
    const c = f.at(0.43, 0.15)
    f.arms(add(c, [0.17, 0.02, -0.01]), [0.05, 0.1, 1])
    props.push(barbell(c))
  } else if (load === 'goblet') {
    const c = f.at(0.33, 0.21)
    f.arms(add(c, [0.045, 0.05, -0.02]), [0.35, -1, 0.1])
    props.push(dumbbell(add(c, [0, 0, 0.01]), Y, { size: 1.15 }))
  } else if (load === 'hands') f.arms(mv([0.1, 0.92, 0.52], [0.1, 1.08, 0.4]), [0.4, -1, 0])
  else if (load === 'dumbbells') {
    f.arms(mv([0.29, 0.28, 0.02], [0.28, 0.7, 0.02]), [0.2, 0, -1])
    props.push(dumbbells(f.hands, Z))
  } else if (load === 'band') {
    f.arms(f.at(0.42, 0.13, 0.2), [0.5, -1, 0.2])
    props.push(both(f.hands, (h, s) => band([s * 0.17, 0.02, 0.02], h)))
  } else {
    const c = f.at(0.435, -0.125)
    f.arms(add(c, [0.29, 0, 0]), [0.25, -1, -0.7])
    props.push(load === 'smith' ? smith(c) : barbell(c))
    if (load === 'box') props.push(block([0, 0.16, -0.31], [0.21, 0.16, 0.17]))
  }
  f.legs([0.18, 0.06, load === 'smith' ? 0.08 : 0], [0.35, 0, 1], { toes: [0.35, -0.12, 1] })
  return scene(f, props, { az: -48, ...view })
}

function hack(m) {
  const up = moving([0, 0, 0], (k) => [0, 0.24 * k * Math.cos(rad(28)), -0.24 * k * Math.sin(rad(28))])
  const f = new Figure(add([0, 0.5, -0.02], up), -28, { muscles: m }).torso({ look: 12 })
  f.arms(f.at(0.44, 0.1, 0.25), [0.6, -1, 0.3])
  f.legs([0.16, 0.13, 0.36], [0.3, 0.5, 1], { toes: [0.2, 0.32, 1] })
  return scene(f, [
    block(f.at(0.27, -0.16), [0.17, 0.36, 0.035], { tilt: -28 }),
    [-1, 1].map((s) => tube(f.at(0.5, 0.02, s * 0.14), f.at(0.5, -0.15, s * 0.14), 0.042, PAD)),
    block([0, 0.055, 0.44], [0.3, 0.03, 0.22], { tilt: -18, color: METAL }),
    [-1, 1].map((s) => tube([s * 0.25, 0.04, 0.42], add(f.at(0.72, -0.2, s * 0.25), mul(up, -0.6)), 0.022, METAL)),
  ])
}

function legPress(m, { single = false, calf = false } = {}) {
  const f = new Figure([0, 0.33, -0.22], -48, { muscles: m }).torso({ look: 22 })
  f.arms(add(f.hip, [0.24, -0.02, 0.05]), [0.6, 0, -1])
  const far = calf ? [0.11, 0.84, 0.36] : mv([0.13, 0.66, 0.29], [0.13, 0.6, 0.2], [0.13, 0.755, 0.433])
  const toes = calf ? mv([0, 0.86, 0.5], [0, 0.9, -0.62]) : [0.06, 0.83, -0.5]
  const n = [0, 0.55, 0.83]
  f.legs(single ? [[0.14, 0.06, 0.3], [-0.1, far[1], far[2]]] : far, single ? [[0.2, 1, 0.2], [-0.2, 1, 0]] : [0.35, 1, 0], { toes: single ? [[0.1, -0.1, 1], toes] : toes })
  const plate = add([0, far[1] + 0.05, far[2] - 0.02], mul(n, calf ? mv(0.13, 0.07) : 0.085))
  return scene(f, [
    seat(f.hip, { tilt: -48, high: 0.33, post: false }),
    block(plate, [0.27, 0.25, 0.028], { tilt: -33, color: METAL }),
    [-1, 1].map((s) => rod(add(plate, [s * 0.2, -0.02, 0.03]), add(plate, [s * 0.34, -0.02, 0.03]), 0.12, PLATE)),
    block([0, 0.09, -0.24], [0.16, 0.09, 0.2], { color: METAL }),
  ], { az: -62 })
}

/** `step`: which foot moves. Forward lunges bring the front foot back, the others bring the rear one forward. */
function lunge(m, load, { rear = 'floor', tilt: lean = 6, tall = 0, step } = {}) {
  const end = { front: [0, 0.85, -0.42], rear: [0, 0.85, 0.35] }[step] ?? (rear === 'box' ? [0, 1.175, 0.25] : [0, 0.755, -0.01])
  const hip = mv([0, 0.52 + tall, 0], end)
  const tilt = mv(lean, step || rear === 'box' ? 1 : lean * 0.5)
  const f = new Figure(hip, tilt, { muscles: m }).torso()
  const props = []
  if (load === 'barbell') {
    const c = f.at(0.435, -0.125)
    f.arms(add(c, [0.29, 0, 0]), [0.25, -1, -0.7])
    props.push(barbell(c))
  } else if (load === 'dumbbells') {
    f.arms([0.29, hip[1] - 0.12, hip[2] + 0.03 + tilt * 0.006], [0.2, 0, -1])
    props.push(dumbbells(f.hands, Z))
  } else if (load === 'hips') f.arms(add(hip, [0.16, 0.08, 0.05]), [1, 0, -0.6])
  else f.arms(f.at(0.33, 0.24, 0.04), [0.8, -1, 0])
  // The near leg is in front.
  const near = step === 'front' ? add(mv([-0.1, 0.06, 0.36], [-0.1, 0.06, -0.42]), [0, 0.1 * hop(), 0]) : [-0.1, 0.06, 0.36]
  if (rear === 'bench') {
    f.legs([[0.1, 0.47, -0.5], near], [[0, -1, 0.25], [0, 0, 1]], { toes: [[0, -0.45, -1], [-0.05, -0.12, 1]] })
    props.push(block([0, 0.36, -0.6], [0.3, 0.04, 0.13]), rod([0, 0.33, -0.6], [0, 0.02, -0.6], 0.03), rod([-0.2, 0.02, -0.6], [0.2, 0.02, -0.6], 0.024))
  } else if (rear === 'box') {
    f.legs([add(mv([0.1, 0.09, -0.3], [0.1, 0.39, 0.27]), [0, 0.2 * hop(), -0.08 * hop()]), [-0.1, 0.39, 0.27]], [[0, 0, 1], [0, 0, 1]], { toes: [mv([0, -0.6, 1], [0, -0.12, 1]), [0, -0.12, 1]] })
    props.push(block([0, 0.165, 0.33], [0.26, 0.165, 0.2]))
  } else {
    const back = [0.1, 0.15 + tall, -0.43]
    const to = { front: [0.1, 0.06, -0.42], rear: [0.1, 0.06, 0.36] }[step] ?? back
    f.legs([add(mv(back, to), [0, step === 'rear' ? 0.08 * hop() : 0, 0]), near], [mv([0, -1, 0.6], step ? [0, -0.1, 1] : [0, -1, 0.6]), [0, 0, 1]], { toes: [mv([0, -1, 0.5], step ? [0.05, -0.12, 1] : [0, -1, 0.5]), [-0.05, -0.12, 1]] })
  }
  return scene(f, props, { az: -58 })
}

// ---- Hinges ------------------------------------------------------------------------------------

function hinge(m, load, { tilt = 66, stiff = false } = {}) {
  const f = new Figure(mv([0, stiff ? 0.82 : 0.79, stiff ? -0.18 : -0.25], [0, 0.85, -0.01]), mv(tilt, 1), { muscles: m }).torso({ look: mv(-22, 0) })
  const s = f.at(0.4)
  const hands = [0.24, s[1] - 0.53, s[2] + mv(-0.03, 0.14)]
  const props = []
  let view = { az: -64 }
  if (load === 'barbell') {
    f.arms(hands, [0, 0, -1])
    props.push(barbell(mid(f.hands), { r: 0.15 }))
  } else if (load === 'dumbbells') {
    f.arms([0.2, hands[1], hands[2]], [0, 0, -1])
    props.push(dumbbells(f.hands))
  } else if (load === 'back') {
    const c = f.at(0.435, -0.125)
    f.arms(add(c, [0.29, 0, 0]), [0.25, -1, -0.7])
    props.push(barbell(c))
  } else if (load === 'cable') {
    f.arms(mv([0.035, 0.5, -0.1], [0.035, 0.74, 0.17]), [0.2, 0, 1])
    props.push(cable([0, 0.22, -1.0], mid(f.hands)))
    view = { az: -72 }
  } else if (load === 'band') {
    const c = f.at(0.45, 0.02, 0.15)
    f.arms(c, [0.6, -1, 0.4])
    props.push(both([c, [-c[0], c[1], c[2]]], (h, k) => band([k * 0.11, 0.02, 0.03], h)))
  }
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, props, view)
}

function deadlift(m, kind) {
  const p = {
    floor: { hip: [0, 0.53, -0.29], tilt: 50, hands: [0.25, 0.25, 0.05], foot: [0.12, 0.06, 0] },
    sumo: { hip: [0, 0.5, -0.2], tilt: 38, hands: [0.1, 0.25, 0.07], foot: [0.37, 0.06, 0] },
    rack: { hip: [0, 0.73, -0.23], tilt: 46, hands: [0.25, 0.49, 0.05], foot: [0.12, 0.06, 0] },
    trap: { hip: [0, 0.55, -0.2], tilt: 40, hands: [0.31, 0.3, 0.04], foot: [0.12, 0.06, 0] },
  }[kind]
  const top = { sumo: [0.1, 0.68, 0.14], trap: [0.31, 0.72, 0.03] }[kind] ?? [0.25, 0.72, 0.14]
  const f = new Figure(mv(p.hip, [0, kind === 'sumo' ? 0.79 : 0.845, -0.01]), mv(p.tilt, 0), { muscles: m }).torso({ look: mv(-24, 0) }).arms(mv(p.hands, top), [0, 0, -1])
  f.legs(p.foot, kind === 'sumo' ? [1, 0, 0.7] : [0.2, 0, 1], { toes: kind === 'sumo' ? [0.8, -0.1, 0.6] : [0.15, -0.12, 1] })
  const c = mid(f.hands)
  const props = []
  if (kind === 'trap') {
    const y = c[1]
    const ring = [[0.31, y, -0.16], [0.31, y, 0.24], [0.14, y, 0.42], [-0.14, y, 0.42], [-0.31, y, 0.24], [-0.31, y, -0.16], [-0.14, y, -0.34], [0.14, y, -0.34]]
    props.push(ring.map((q, i) => tube(q, ring[(i + 1) % 8], 0.02)))
    props.push([-1, 1].map((s) => [rod([s * 0.31, y, 0.04], [s * 0.56, y, 0.04], 0.02), rod([s * 0.4, y, 0.04], [s * 0.46, y, 0.04], 0.21, PLATE)]))
  } else props.push(barbell(c, { r: kind === 'rack' ? 0.17 : 0.21 }))
  if (kind === 'rack') props.push(uprights(0.33, 0.12, 0.95), [-1, 1].map((s) => rod([s * 0.33, 0.455, 0.14], [s * 0.33, 0.455, -0.12], 0.022, PLATE)))
  return scene(f, props, { az: kind === 'sumo' ? -28 : -52 })
}

function singleLegHinge(m) {
  const f = new Figure(mv([0, 0.84, -0.04], [0, 0.85, 0]), mv(72, 0), { muscles: m }).torso({ look: mv(-20, 0) }).arms(mv([0.18, 0.44, 0.33], [0.22, 0.72, 0.04]), [0, 0, -1])
  f.legs([swing([0.06, 0.92, -0.8], [0.08, 0.1, -0.12], [0, 0, 1]), [-0.04, 0.06, 0.02]], [[0, -1, 0.2], [0, 0, 1]], { toes: [mv([0, -1, -0.2], [0, -0.5, 1]), [0, -0.12, 1]] })
  return scene(f, [], { az: -66 })
}

function kettlebell(m) {
  const f = new Figure(mv([0, 0.84, -0.02], [0, 0.72, -0.27]), mv(0, 54), { muscles: m }).torso({ look: mv(0, -26) }).arms(swing([0.035, 1.2, 0.55], [0.035, 0.56, -0.16], [0.5, 0, -1]), [0.5, -1, 0])
  f.legs([0.18, 0.06, 0], [0.2, 0, 1], { toes: [0.3, -0.12, 1] })
  // it hangs on in the direction of the arms
  const out = norm(mv([0, 0, 1], [0, -0.75, -0.7]))
  const c = add(mid(f.hands), mul(out, 0.05))
  const at = (x, y, z) => add(add(c, [x, y, 0]), mul(out, z))
  return scene(f, [{ kind: 'cone', a: at(0, -0.01, 0.15), b: at(0, -0.01, 0.17), ra: 0.11, rb: 0.105, color: PLATE }, tube(at(-0.06, 0, 0), at(0.06, 0, 0), 0.02, PLATE), [-1, 1].map((s) => tube(at(s * 0.06, 0, 0), at(s * 0.055, -0.01, 0.1), 0.02, PLATE))], { az: -58, crop: 0.3 })
}

function hyperextension(m) {
  const f = new Figure([0, 0.74, 0], mv(62, 56, 122), { muscles: m }).torso({ look: mv(-10, -4, 6) })
  f.arms(f.at(0.35, 0.16, -0.07), [1, -0.2, 0])
  f.legs([0.09, 0.2, -0.56], [0, 0.6, 1], { toes: [0.05, -0.75, 1] })
  return scene(f, [
    block([0, 0.6, 0.08], [0.17, 0.13, 0.04], { tilt: 38 }),
    tube([0, 0.56, 0.12], [0, 0.02, 0.2], 0.03, METAL),
    tube([0, 0.02, 0.24], [0, 0.02, -0.62], 0.026, METAL),
    tube([0, 0.4, 0.14], [0, 0.12, -0.6], 0.026, METAL),
    rod([-0.18, 0.29, -0.6], [0.18, 0.29, -0.6], 0.045, PAD),
  ], { az: -66 })
}

function thrust(m, load) {
  const shoulders = [0, 0.47 + 0.4 * Math.cos(rad(-87)), 0.4 * Math.sin(rad(-87))]
  const tilt = mv(-87, -48)
  const f = new Figure(hipFor(shoulders, 0.4, tilt), tilt, { muscles: m }).torso({ look: mv(30, 14) })
  const top = add(f.hip, mv([0, 0.13, 0.02], [0, 0.1, 0.11]))
  const props = []
  if (load === 'barbell') {
    const c = add(top, [0, 0.035, 0])
    f.arms(add(c, [0.26, 0, 0]), [1, 0.2, -0.3])
    props.push(barbell(c, { r: 0.18 }))
  } else if (load === 'dumbbell') {
    const c = add(top, [0, 0.07, 0])
    f.arms(add(c, [0.16, -0.02, 0]), [1, 0.2, -0.3])
    props.push(dumbbell(c, X, { size: 1.25 }))
  } else {
    const c = add(top, [0, 0.045, 0])
    f.arms(add(f.hip, [0.27, 0.0, -0.06]), [1, 0.2, -0.3])
    props.push(rod(add(c, [-0.25, 0, 0]), add(c, [0.25, 0, 0]), 0.06, PAD), [-1, 1].map((s) => [tube(add(c, [s * 0.27, 0, 0]), [s * 0.27, 0.14, -0.62], 0.024, METAL), rod([s * 0.29, 0.5, 0], [s * 0.36, 0.5, 0], 0.13, PLATE)]))
  }
  f.legs([0.14, 0.06, 0.41], [0.15, 1, 0], { toes: [0.1, -0.1, 1] })
  return scene(f, [props, block([0, 0.31, -0.42], [0.36, 0.045, 0.12]), [-1, 1].map((s) => rod([s * 0.26, 0.28, -0.42], [s * 0.26, 0, -0.42], 0.026))], { az: -56 })
}

function bridge(m, { load, single } = {}) {
  const shoulders = [0, 0.36 + 0.4 * Math.cos(rad(-124)), 0.4 * Math.sin(rad(-124))]
  const tilt = mv(-124, -91)
  const f = new Figure(hipFor(shoulders, 0.4, tilt), tilt, { muscles: m }).torso({ look: mv(34, 6) })
  const props = []
  if (load) {
    const c = add(f.hip, [0, 0.15, 0.05])
    f.arms(add(c, [0.27, 0, 0]), [1, 0, -0.3])
    props.push(barbell(c, { r: 0.18 }))
  } else f.arms([0.27, 0.05, 0.1], [0.5, 1, 0])
  f.legs(single ? [mv([0.1, 0.72, 0.68], [0.1, 0.5, 0.76]), [-0.13, 0.06, 0.4]] : [0.13, 0.06, 0.4], [0.1, 1, 0], { toes: single ? [[0, 0.9, 0.5], [-0.1, -0.1, 1]] : [0.1, -0.1, 1] })
  return scene(f, props, { az: -60 })
}

// ---- Presses -------------------------------------------------------------------------------------

/** `hands` and `to` count from the shoulders: where the picture has them and the other end. */
function lying(m, { kind = 'flat', hands, to, pole = [1, -0.35, 0], poleTo, look = 0 }) {
  const p = {
    flat: { hip: [0, 0.5, 0.24], tilt: -90, foot: [0.24, 0.06, 0.52], knee: [0.3, 1, 0.7] },
    incline: { hip: [0, 0.47, 0.14], tilt: -47, foot: [0.2, 0.06, 0.52], knee: [0.2, 1, 0.6] },
    decline: { hip: [0, 0.62, 0.24], tilt: -108, foot: [0.1, 0.4, 0.68], knee: [0, 1, 0.3] },
    floor: { hip: [0, 0.125, 0.24], tilt: -90, foot: [0.14, 0.06, 0.64], knee: [0.15, 1, 0] },
  }[kind]
  const f = new Figure(p.hip, p.tilt, { muscles: m }).torso({ look })
  const s = f.at(0.4)
  const from = (h) => [h[0], s[1] + h[1], s[2] + h[2]]
  f.arms(swing(from(hands), from(to), poleTo), pole)
  f.legs(p.foot, p.knee, { toes: kind === 'decline' ? [0, 0.6, 1] : [0.15, -0.12, 1] })
  const props = []
  if (kind === 'flat') props.push(bench([0, 0.34, -0.03], 1.14))
  if (kind === 'incline') props.push(seat(f.hip, { tilt: -47, high: 0.38 }))
  if (kind === 'decline') props.push(bench([0, 0.43, -0.06], 1.1, { tilt: -18 }), rod([-0.17, 0.5, 0.66], [0.17, 0.5, 0.66], 0.045, PAD), rod([0, 0.48, 0.66], [0, 0.02, 0.66], 0.026))
  return { f, props }
}

function press(m, kind, load, { grip, view } = {}) {
  const g = grip ?? (load === 'barbell' || load === 'smith' ? 0.28 : 0.2)
  const bar = load === 'barbell' || load === 'smith'
  const low = { flat: [0.15, 0.1], incline: [0.1, 0.15], decline: [0.17, 0.05], floor: [0.2, 0.13] }[kind]
  const { f, props } = lying(m, {
    kind,
    hands: [g, 0.45, kind === 'incline' ? 0.1 : 0.03],
    to: [grip ? g + 0.02 : bar ? g : load === 'neutral' ? 0.25 : 0.31, ...low],
    pole: grip ? [0.5, -0.8, 0.8] : [1, -0.35, 0],
    poleTo: grip ? [0.4, -1, 0.9] : [1, -0.9, 0.5],
  })
  if (load === 'barbell') props.push(barbell(mid(f.hands)))
  if (load === 'smith') props.push(smith(mid(f.hands)))
  if (load === 'dumbbells') props.push(dumbbells(f.hands))
  if (load === 'neutral') props.push(dumbbells(f.hands, Z))
  return scene(f, props, { az: -52, el: 17, ...view })
}

function pushup(m, kind = 'floor') {
  const p = {
    floor: { hip: [0, 0.35, 0], tilt: 80, hands: [0.25, 0.05, 0.42], foot: [0.08, 0.11, -0.75] },
    feet: { hip: [0, 0.45, 0], tilt: 97, hands: [0.25, 0.05, 0.44], foot: [0.08, 0.52, -0.77] },
    hands: { hip: [0, 0.48, 0], tilt: 60, hands: [0.23, 0.45, 0.45], foot: [0.08, 0.11, -0.67] },
    pike: { hip: [0, 0.8, 0], tilt: 143, hands: [0.22, 0.05, 0.42], foot: [0.1, 0.11, -0.36] },
  }[kind]
  const range = { floor: [0.2, 0.575], feet: [0.21, 0.575], hands: [0.6, 0.91] }[kind]
  if (K != null) Object.assign(p, range ? plankAt(p.foot, mix(range[0], range[1], K)) : { hip: mix([0, 0.76, 0.02], [0, 0.8, 0], K), tilt: mix(160, 130, K) })
  const f = new Figure(p.hip, p.tilt, { muscles: m }).torso({ look: kind === 'pike' ? 0 : -24 }).arms(p.hands, [0.8, 0.5, -1])
  f.legs(p.foot, [0, -1, 1], { toes: kind === 'feet' ? [0, -0.8, -0.6] : [0, -1, 0.5] })
  const props = []
  if (kind === 'feet') props.push(block([0, 0.2, -0.8], [0.3, 0.2, 0.16]))
  if (kind === 'hands') props.push(block([0, 0.2, 0.5], [0.34, 0.2, 0.15]))
  return scene(f, props, { az: -60, el: kind === 'pike' ? 14 : 9 })
}

function handstand(m) {
  const f = new Figure(mv([0, 1.02, 0], [0, 0.83, 0]), 180, { muscles: m }).torso({ look: -20 }).arms([0.25, 0.05, -0.05], [1, 0, 0.8])
  f.legs(mv([0.06, 1.81, 0.02], [0.06, 1.62, 0.02]), [0, 0, -1], { toes: [0, 1, -0.1] })
  return scene(f, [], { az: 150 })
}

function dips(m, { lean = 6, machine = false } = {}) {
  if (machine) {
    const f = new Figure([0, 0.5, -0.05], 4, { muscles: m }).torso().arms(swing3([0.29, 0.52, 0.12], [0.29, 0.72, 0.14], [0.29, 0.41, 0.08]), [0.3, 0, -1])
    f.legs([0.13, 0.06, 0.34], [0.1, 1, 0.5])
    return scene(f, [seat(f.hip, {}), both(f.hands, (h) => [rod(add(h, [0, 0, -0.1]), add(h, [0, 0, 0.12]), 0.024, PLATE), tube(add(h, [0.03 * Math.sign(h[0]), 0, -0.1]), [h[0], 0.62, -0.4], 0.022, METAL)])], { az: -50 })
  }
  const up = mv(0, -0.07, 0.19)
  const f = new Figure([0, 0.76 + lean * 0.0012 + up, -lean * 0.004], lean, { muscles: m }).torso({ look: lean * 0.5 })
  f.arms([0.27, 0.84, 0.03], [0.35, 0.2, -1])
  f.legs([0.07, 0.34 + up, -0.36], [0, -0.3, 1], { toes: [0, -1, -0.5] })
  return scene(f, [[-1, 1].map((s) => [rod([s * 0.27, 0.8, -0.3], [s * 0.27, 0.8, 0.3], 0.024), rod([s * 0.27, 0.8, -0.27], [s * 0.27, 0, -0.27], 0.024), rod([s * 0.27, 0.8, 0.27], [s * 0.27, 0, 0.27], 0.024)])], { az: -48 })
}

function benchDips(m) {
  const f = new Figure(mv([0, 0.33, 0.08], [0, 0.26, 0.08], [0, 0.55, 0.04]), 3, { muscles: m }).torso().arms([0.22, 0.45, -0.17], [0.2, 0.2, -1])
  f.legs([0.09, 0.08, mv(0.84, 0.64, 0.64)], [0, 1, 0], { toes: [0, 1, 0.4] })
  return scene(f, [block([0, 0.36, -0.25], [0.4, 0.045, 0.13]), [-1, 1].map((s) => rod([s * 0.3, 0.33, -0.25], [s * 0.3, 0, -0.25], 0.026))], { az: -58 })
}

/** Seated machine press: straight ahead or upwards, handles on lever arms. */
function machinePress(m, { up = 0, tilt = -8, plates = false, triceps = false } = {}) {
  const f = new Figure([0, 0.5, -0.1], tilt, { muscles: m }).torso()
  const s = f.at(0.4)
  const to = triceps ? [0.13, s[1] - 0.33, s[2] + 0.36] : [0.25, s[1] - 0.06 + up * 0.46, s[2] + 0.44 - up * 0.36]
  const back = triceps ? [0.13, s[1] - 0.07, s[2] + 0.27] : [0.31, s[1] - 0.1 + up * 0.16, s[2] + 0.16]
  f.arms(swing(to, back, triceps ? undefined : [1, -0.6, -0.5]), triceps ? [0.2, -1, -0.6] : [1, -0.5, 0])
  f.legs([0.17, 0.06, 0.32], [0.15, 1, 0.5])
  const lever = both(f.hands, (h, k) => {
    const out = add(h, [k * 0.11, 0, 0])
    const pivot = triceps ? [out[0], 0.62, -0.38] : up > 0.7 ? [out[0], 0.72, -0.42] : [out[0], 1.32, -0.2]
    return [rod(add(h, [-k * 0.05, 0, 0]), out, 0.022, PLATE), tube(out, pivot, 0.024, METAL), plates ? rod(add(lerp(out, pivot, 0.35), [k * 0.02, 0, 0]), add(lerp(out, pivot, 0.35), [k * 0.09, 0, 0]), 0.13, PLATE) : []]
  })
  return scene(f, [seat(f.hip, { tilt }), lever, triceps ? block(add(f.at(0.12, 0.24), [0, 0, 0]), [0.2, 0.03, 0.1], { tilt: -25 }) : []], { az: -46 })
}

function standingPush(m, kind) {
  const f = new Figure([0, 0.84, 0], 10, { muscles: m }).torso()
  const props = []
  f.arms(swing([0.17, 1.17, 0.52], [0.33, 1.13, 0.2], [1, -0.5, -0.6]), [1, -0.4, 0])
  f.legs([[0.1, 0.08, -0.3], [-0.1, 0.06, 0.2]], [[0, 0, 1], [0, 0, 1]], { toes: [[0, -0.4, 1], [0, -0.12, 1]] })
  if (kind === 'cable') props.push(both(f.hands, (h, s) => [cable([s * 0.55, 1.2, -0.75], add(h, [s * 0.02, 0, -0.02])), rod(add(h, [0, -0.06, 0]), add(h, [0, 0.06, 0]), 0.02, PLATE)]))
  else props.push(both(f.hands, (h, s) => band(add(h, [s * 0.02, 0, 0]), [s * 0.235, 1.13, 0.05], [s * 0.15, 1.13, -0.13], [0, 1.13, -0.15])))
  return scene(f, props, { az: -50, ...CLOSE })
}

function overhead(m, load, { seated = false, dip = 0 } = {}) {
  const hip = seated ? [0, 0.5, -0.05] : [0, 0.855 - mv(dip, 0, dip), dip ? mv(-0.03, 0, -0.03) : 0]
  const f = new Figure(hip, seated ? -5 : 0, { muscles: m }).torso()
  const s = f.at(0.4)
  const props = []
  if (load === 'arnold') {
    f.arms(swing([0.13, s[1] - 0.02, s[2] + 0.27], [0.21, s[1] + 0.48, s[2] + 0.03], [1, -0.2, 0.1]), [0.25, -1, 0.3])
    props.push(dumbbells(f.hands))
  } else {
    const wide = load === 'barbell' || load === 'smith' ? 0.28 : 0.23
    const low = load === 'barbell' ? [wide, s[1] + 0.05, s[2] + 0.17] : load === 'smith' ? [wide, s[1] + 0.05, s[2] + 0.15] : [0.32, s[1] + 0.1, s[2] + 0.05]
    f.arms(swing([wide, s[1] + 0.47, s[2] + 0.02], low, load === 'barbell' || load === 'smith' ? [0.7, -1, 0.3] : [1, -1, 0.1]), [1, -0.2, 0.1])
    if (load === 'barbell') props.push(barbell(mid(f.hands), { r: 0.15 }))
    if (load === 'smith') props.push(smith(mid(f.hands)))
    if (load === 'dumbbells') props.push(dumbbells(f.hands))
    if (load === 'band') props.push(both(f.hands, (h, k) => band([k * 0.13, 0.02, 0.03], add(h, [k * 0.03, 0, 0]))))
    if (load === 'machine') props.push(both(f.hands, (h, k) => [rod(add(h, [-k * 0.05, 0, 0]), add(h, [k * 0.12, 0, 0]), 0.022, PLATE), tube(add(h, [k * 0.12, 0, 0]), [k * 0.35, 0.85, -0.42], 0.024, METAL)]))
  }
  if (seated) {
    f.legs([0.17, 0.06, 0.34], [0.15, 1, 0.5])
    props.push(seat(hip, { tilt: -5 }))
  } else f.legs([0.13, 0.06, 0], [0.1, 0, 1])
  return scene(f, props, { az: -38, el: 10, crop: seated ? null : 0.6 })
}

function landmine(m) {
  const f = new Figure([0, 0.84, -0.05], 12, { muscles: m }).torso()
  const end = [-0.12, 1.45, 0.33]
  f.arms([[0.2, 0.9, 0.05], swing(end, [-0.19, 1.27, 0.11], [-0.4, -1, -0.2])], [[1, 0, -0.6], [-0.7, -1, 0]])
  f.legs([[0.1, 0.06, 0.12], [-0.1, 0.08, -0.32]], [[0, 0, 1], [0, 0, 1]])
  const base = [-0.12, 0.03, 1.25]
  const grip = moving(end, () => f.hands[1])
  const on = (t) => lerp(grip, base, t)
  return scene(f, [tube(on(-0.04), base, 0.022), rod(on(0.1), on(0.145), 0.14, PLATE), block([-0.12, 0.03, 1.25], [0.09, 0.03, 0.09], { color: PLATE })], { az: -64 })
}

// ---- Rows ------------------------------------------------------------------------------------------

function row(m, load, { tilt = 58, grip = 0.27, low = false } = {}) {
  const f = new Figure([0, 0.77, -0.24], tilt, { muscles: m }).torso({ look: -24 })
  const s = f.at(0.4)
  const props = []
  if (low) f.arms(swing([grip, Math.max(0.24, s[1] - 0.53), s[2] - 0.02], [grip, s[1] - 0.24, s[2] - 0.08], [0.6, 0.7, -1]), [0.2, 0, -1])
  else f.arms(swing([grip, s[1] - 0.3, s[2] - 0.12], [grip, s[1] - 0.52, s[2] + (load === 'smith' ? -0.08 : 0.03)], [0.2, 0, -1]), [grip > 0.2 ? 0.6 : 0.1, 0.7, -1])
  if (load === 'barbell') props.push(barbell(mid(f.hands), { r: low ? 0.2 : 0.16 }))
  if (load === 'smith') props.push(smith(mid(f.hands)))
  if (load === 'dumbbells') props.push(dumbbells(f.hands, Z))
  if (load === 'tbar') {
    const c = mid(f.hands)
    const base = [0, 0.04, -0.85]
    const on = (t) => lerp(c, base, t)
    props.push(tube(on(-0.24), base, 0.022), handle(f.hands, 0.05), rod(on(-0.08), on(-0.14), 0.17, PLATE), rod(on(-0.14), on(-0.18), 0.13, '#4a3f86'))
  }
  f.legs([load === 'tbar' ? 0.17 : 0.12, 0.06, -0.02], [0.1, 0, 1])
  return scene(f, props, { az: -58, el: 22 })
}

function oneArmRow(m) {
  const f = new Figure([0, 0.77, -0.14], 74, { muscles: m }).torso({ look: -16 })
  f.arms([[0.17, 0.45, 0.33], swing([-0.23, 0.62, 0.08], [-0.2, 0.36, 0.24], [-0.2, 0, -1])], [[0.5, 0, -1], [-0.2, 1, -0.8]])
  f.legs([[0.12, 0.47, -0.5], [-0.2, 0.06, -0.12]], [[0, -1, 0.7], [0, 0, 1]], { toes: [[0, -0.3, -1], [0, -0.12, 1]] })
  return scene(f, [bench([0.12, 0.36, -0.06], 1.1, { legs: false }), [-1, 1].map((s) => rod([0.12, 0.33, -0.06 + s * 0.42], [0.12, 0, -0.06 + s * 0.42], 0.028)), dumbbell(f.hands[1], Z)], { az: -58, el: 18 })
}

function inclineRow(m, load) {
  const f = new Figure([0, 0.64, -0.16], 47, { muscles: m }).torso({ look: -14 })
  f.arms(swing([0.25, f.at(0.4)[1] - 0.29, f.at(0.4)[2] - 0.12], [0.24, f.at(0.4)[1] - 0.52, f.at(0.4)[2] + 0.02], [0.2, 0, -1]), [0.5, 0.5, -1])
  f.legs([0.15, 0.07, -0.46], [0, -0.1, 1], { toes: [0, -0.7, 1] })
  const pad = f.at(0.27, 0.165)
  const props = [block(pad, [0.13, 0.32, 0.035], { tilt: 47 }), tube(f.at(0.2, 0.19), [0, 0.02, 0.28], 0.03, METAL), rod([-0.18, 0.02, 0.28], [0.18, 0.02, 0.28], 0.024), tube([0, 0.02, 0.28], [0, 0.02, -0.4], 0.024, METAL)]
  if (load === 'dumbbells') props.push(dumbbells(f.hands, Z))
  else props.push(barbell(mid(f.hands), { half: 0.42, inner: 0.31, r: 0.13 }))
  return scene(f, props, { az: -60, el: 20 })
}

function cableRow(m, { one = false } = {}) {
  const f = new Figure([0, 0.42, -0.24], mv(0, 12), { muscles: m }).torso()
  if (one) f.arms([[0.13, 0.52, 0.12], swing([-0.17, 0.66, -0.05], [-0.13, 0.72, 0.34], [-0.2, -1, -0.3])], [[0.6, 0, -1], [-0.25, -0.1, -1]])
  else f.arms(swing([0.05, 0.66, 0.0], [0.05, 0.72, 0.34], [0.5, -1, -0.3]), [0.5, -0.1, -1])
  f.legs([0.11, 0.22, 0.44], [0.12, 1, 0], { toes: [0, 1, 0.35] })
  const grab = one ? f.hands[1] : mid(f.hands)
  return scene(f, [
    cable([0, 0.6, 1.0], add(grab, [0, 0, 0.05])),
    one ? rod(add(grab, [0, -0.06, 0.03]), add(grab, [0, 0.06, 0.03]), 0.02, PLATE) : both(f.hands, (h) => rod(add(h, [0, -0.06, 0.02]), add(h, [0, 0.06, 0.02]), 0.021, PLATE)),
    block([0, 0.27, -0.2], [0.16, 0.035, 0.36]),
    [-0.42, 0.06].map((z) => rod([0, 0.25, z], [0, 0, z], 0.028)),
    block([0, 0.2, 0.56], [0.24, 0.17, 0.025], { tilt: -15, color: METAL }),
  ], { az: -118, el: 14 })
}

function machineRow(m, { high = false } = {}) {
  const f = new Figure([0, 0.5, -0.12], 6, { muscles: m }).torso()
  const s = f.at(0.4)
  f.arms(high ? swing([0.27, s[1] + 0.06, s[2] + 0.27], [0.24, s[1] + 0.26, s[2] + 0.44], [0.6, -1, 0]) : swing([0.24, s[1] - 0.2, s[2] + 0.13], [0.22, s[1] - 0.12, s[2] + 0.5], [0.5, -1, -0.2]), high ? [0.7, -0.5, -0.4] : [0.35, -0.1, -1])
  f.legs([0.16, 0.06, 0.22], [0.15, 1, 0.5])
  return scene(f, [
    seat(f.hip, { back: false }),
    block(f.at(0.26, 0.185), [0.12, 0.17, 0.035], { tilt: 6 }),
    tube(f.at(0.26, 0.21), [0, 0.02, 0.36], 0.028, METAL),
    both(f.hands, (h, k) => [rod(add(h, [0, -0.06, 0]), add(h, [0, 0.06, 0]), 0.022, PLATE), tube(add(h, [k * 0.02, high ? 0.06 : -0.06, 0]), high ? [k * 0.27, 1.5, 0.52] : [k * 0.24, 0.32, 0.52], 0.022, METAL), rod(high ? [k * 0.27, 1.32, 0.45] : [k * 0.26, 0.42, 0.44], high ? [k * 0.35, 1.32, 0.45] : [k * 0.34, 0.42, 0.44], 0.13, PLATE)]),
  ], { az: -122 })
}

function invertedRow(m) {
  // the hands stay at the straps, the body turns around the heels
  const s = [0, 0.42 + 0.4 * Math.cos(rad(-62)), 0.4 * Math.sin(rad(-62))]
  const low = plankAt([0, 0.08, -0.71], 0.36)
  const f = new Figure(mv([0, 0.42, 0], [0, low.hip[1], -low.hip[2]]), mv(-62, -low.tilt), { muscles: m }).torso()
  f.arms([0.22, s[1] + 0.27, s[2] + 0.05], [0.6, -1, -0.5])
  f.legs([0.07, 0.08, 0.71], [0, 1, 0.4], { toes: [0, 1, 0.5] })
  const y = 1.42
  return scene(f, [both(f.hands, (h) => [tube(add(h, [0, 0.03, 0]), [h[0], y, h[2]], 0.012, BAND), rod(add(h, [0, 0, -0.06]), add(h, [0, 0, 0.06]), 0.022, PLATE)]), rod([-0.42, y, s[2] + 0.05], [0.42, y, s[2] + 0.05], 0.024)], { az: -74, el: 2 })
}

function bandRow(m) {
  const f = new Figure([0, 0.115, -0.25], 0, { muscles: m }).torso()
  f.arms(swing([0.16, 0.37, -0.03], [0.11, 0.42, 0.26], [0.5, -1, -0.3]), [0.5, -0.1, -1])
  f.legs([0.09, 0.1, 0.52], [0.1, 1, 0], { toes: [0, 1, 0.15] })
  return scene(f, [both(f.hands, (h, s) => band(h, [s * 0.1, 0.17, 0.57], [0, 0.17, 0.59]))], { az: -112, el: 18 })
}

// ---- Pulling down and up -----------------------------------------------------------------------------

function pullup(m, { grip = 0.32, extra, under = false } = {}) {
  const top = 1.78
  const up = mv(0, 0.17, -0.2)
  const f = new Figure([0, 1.02 + up, -0.03], -6, { muscles: m }).torso({ look: -8 })
  f.arms([grip, top - 0.03, 0.06], under ? [0.1, -0.4, 1] : [1, -0.6, 0.2])
  const props = [rod([-0.52, top, 0.06], [0.52, top, 0.06], 0.026)]
  if (extra === 'machine') {
    f.legs([0.09, 0.52 + up, -0.46], [0, -0.5, 1], { toes: [0, -0.3, -1] })
    props.push(block([0, 0.52 + up, -0.02], [0.2, 0.04, 0.17]), tube([0, 0.5 + up, 0.05], [0, 0.4 + up, 0.5], 0.026, METAL), block([0, 0.95, 0.52], [0.05, 0.95, 0.05], { color: METAL, round: 0.02 }))
  } else {
    f.legs([0.07, 0.4 + up, -0.3], [0, -0.2, 1], { toes: [0, -1, -0.5] })
    if (extra === 'plate') props.push([-1, 1].map((s) => tube([s * 0.09, 0.96 + up, 0.08], [0, 0.6 + up, 0.16], 0.01, '#efeaff')), rod([0, 0.5 + up, 0.135], [0, 0.5 + up, 0.19], 0.13, PLATE))
    if (extra === 'band') props.push(band([-0.04, top, 0.06], [-0.1, 0.68 + up, 0.17], [0.1, 0.68 + up, 0.17], [0.04, top, 0.06]))
  }
  return scene(f, props, { az: under ? -128 : -146, el: 8, floor: 0.02 })
}

function pulldown(m, { grip = 0.36, kind = 'bar', one = false } = {}) {
  const f = new Figure([0, 0.5, -0.03], -9, { muscles: m }).torso({ look: -6 })
  const s = f.at(0.4)
  const y = s[1] + (grip > 0.3 ? 0.24 : 0.16)
  const z = s[2] + (grip > 0.3 ? 0.12 : 0.25)
  const low = [grip, s[1] + 0.05, s[2] + (grip > 0.3 ? 0.17 : 0.22)]
  const high = [grip, s[1] + 0.5, s[2] + (grip > 0.3 ? 0.06 : 0.17)]
  const flip = (p) => [-p[0], p[1], p[2]]
  if (one) f.arms([[0.2, 0.55, 0.22], swing3([-0.2, y, z], flip(low), flip(high), [-0.7, -0.6, 0.3])], [[0.8, 0, -1], [-0.5, -1, 0]])
  else f.arms(swing3([grip, y, z], low, high, [0.8, -0.6, 0.4]), grip > 0.3 ? [0.5, -1, 0.1] : [0.35, -1, 0.1])
  f.legs([0.15, 0.06, 0.3], [0.15, 1, 0.5])
  const props = [seat(f.hip, { back: false }), rod([-0.2, 0.7, 0.3], [0.2, 0.7, 0.3], 0.055, PAD), rod([0, 0.68, 0.36], [0, 0.02, 0.42], 0.024)]
  const c = one ? f.hands[1] : mid(f.hands)
  const top = [c[0], 1.86, 0.2]
  if (kind === 'band') props.push(both(f.hands, (h) => band(h, [0, 1.8, 0.2]).map((t) => ({ ...t, loose: true }))))
  else {
    props.push(tube(top, add(c, [0, kind === 'v' ? 0.11 : 0.05, 0]), 0.01, '#efeaff', { loose: true }))
    if (one) props.push(rod(add(c, [0, 0, -0.07]), add(c, [0, 0, 0.07]), 0.021, PLATE), [-1, 1].map((k) => tube(add(c, [0, 0.09, 0]), add(c, [0, 0, k * 0.06]), 0.012)))
    else if (kind === 'v') props.push(both(f.hands, (h) => [tube(add(c, [0, 0.12, 0]), h, 0.022, PLATE)]))
    else if (grip > 0.3) props.push(tube(add(c, [-0.27, 0.05, 0]), add(c, [0.27, 0.05, 0]), 0.021), [-1, 1].map((k) => tube(add(c, [k * 0.27, 0.05, 0]), add(c, [k * 0.47, -0.04, 0]), 0.021)))
    else props.push(handle(f.hands, 0.12, 0.021))
  }
  return scene(f, props, { az: grip > 0.3 ? -142 : -128, el: 10 })
}

function straightArm(m) {
  const f = new Figure([0, 0.84, -0.12], 24, { muscles: m }).torso()
  f.arms(swing3([0.17, 0.83, 0.38], [0.17, 0.74, 0.27], [0.17, 1.42, 0.5], [0.3, -1, -0.3]), [0.3, 0, -1])
  f.legs(FEET, [0.1, 0, 1])
  const c = mid(f.hands)
  return scene(f, [handle(f.hands, 0.08), cable([0, 1.85, 0.85], c)], { az: -66, ...CLOSE })
}

// ---- Arms ----------------------------------------------------------------------------------------------

function curl(m, load) {
  const f = new Figure(STAND, 0, { muscles: m }).torso()
  const props = []
  const wide = { barbell: 0.21, ez: 0.14, rope: 0.05, bar: 0.17, band: 0.2 }[load] ?? 0.21
  const up = [wide, 1.12, 0.31]
  if (load === 'dumbbells' || load === 'hammer') {
    // one arm after the other
    f.arms([swing([0.23, 0.73, 0.06], [0.23, 1.14, 0.3], [0, -1, -0.5]), swing([-0.23, 1.14, 0.3], [-0.23, 0.73, 0.06], [0, -0.2, -1])], [[0, -0.2, -1], [0, -1, -0.5]])
    if (load === 'hammer') props.push(dumbbell(f.hands[0], mv(Z, [0, 0.8, 0.6])), dumbbell(f.hands[1], mv([0, 0.8, 0.6], Z)))
    else props.push(dumbbell(f.hands[0]), dumbbell(f.hands[1]))
  } else f.arms(swing(up, [wide + 0.02, 0.73, 0.13], [0.1, -0.2, -1]), [0.1, -1, -0.5])
  const c = mid(f.hands)
  if (load === 'barbell') props.push(barbell(c, { r: 0.13, half: 0.44, inner: 0.33 }))
  if (load === 'ez') props.push(ezbar(c))
  if (load === 'bar') props.push(handle(f.hands, 0.08), cable([0, 0.12, 0.85], c))
  if (load === 'rope') props.push(rope(add(c, [0, -0.13, 0.12]), f.hands), cable([0, 0.12, 0.85], add(c, [0, -0.13, 0.12])))
  if (load === 'band') props.push(both(f.hands, (h, s) => band([s * 0.11, 0.02, 0.04], h)))
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, props, { az: -44, ...CLOSE })
}

function preacher(m, load) {
  const f = new Figure([0, 0.52, -0.24], 14, { muscles: m }).torso()
  f.arms(swing([0.14, 0.99, 0.36], [0.14, 0.58, 0.26], [0, -1, -0.2]), [0.05, -1, 0.35])
  f.legs([0.17, 0.06, 0.08], [0.25, 1, 0.6])
  const c = mid(f.hands)
  return scene(f, [
    seat(f.hip, { back: false }),
    block([0, 0.7, 0.13], [0.21, 0.2, 0.035], { tilt: -42 }),
    tube([0, 0.66, 0.14], [0, 0.02, 0.24], 0.03, METAL),
    load === 'barbell' ? barbell(c, { r: 0.12, half: 0.4, inner: 0.29 }) : [handle(f.hands, 0.06, 0.024), [-1, 1].map((s) => tube([s * 0.25, c[1], c[2]], [s * 0.25, 0.7, 0.2], 0.022, METAL)), rod([-0.25, c[1], c[2]], [0.25, c[1], c[2]], 0.018)],
  ], { az: -56 })
}

function concentration(m) {
  const f = new Figure([0, 0.48, -0.1], 38, { muscles: m }).torso({ look: 10 })
  f.arms([[0.26, 0.5, 0.2], swing([-0.1, 0.68, 0.38], [-0.14, 0.28, 0.28], [0, -0.3, -1])], [[0.8, 0, -0.4], [0, -1, 0]])
  f.legs([0.25, 0.06, 0.22], [0.5, 1, 0.5], { toes: [0.4, -0.12, 1] })
  return scene(f, [dumbbell(f.hands[1]), seat(f.hip, { back: false })], { az: -34 })
}

function inclineCurl(m) {
  const f = new Figure([0, 0.47, 0.1], -38, { muscles: m }).torso()
  const s = f.at(0.4)
  const down = (k) => [k * 0.24, s[1] - 0.52, s[2] + 0.02]
  const up = (k) => [k * 0.24, s[1] - 0.22, s[2] + 0.25]
  f.arms([swing(down(1), up(1), [0, -1, -0.4]), swing(up(-1), down(-1), [0, 0, -1])], [[0, 0, -1], [0, -1, -0.4]])
  f.legs([0.17, 0.06, 0.5], [0.2, 1, 0.6])
  return scene(f, [seat(f.hip, { tilt: -38, high: 0.38 }), dumbbells(f.hands)], { az: -52 })
}

function spider(m) {
  const f = new Figure([0, 0.66, -0.2], 48, { muscles: m }).torso({ look: -10 })
  const s = f.at(0.4)
  f.arms(swing([0.13, s[1] - 0.24, s[2] + 0.26], [0.13, s[1] - 0.52, s[2] + 0.07], [0, -0.3, -1]), [0, -1, -0.1])
  f.legs([0.14, 0.07, -0.44], [0, -0.1, 1], { toes: [0, -0.7, 1] })
  return scene(f, [block(f.at(0.22, 0.165), [0.13, 0.28, 0.035], { tilt: 48 }), tube(f.at(0.16, 0.19), [0, 0.02, 0.2], 0.03, METAL), rod([-0.18, 0.02, 0.2], [0.18, 0.02, 0.2], 0.024), ezbar(mid(f.hands))], { az: -52 })
}

function wrist(m, over = false) {
  const f = new Figure([0, 0.5, -0.22], 34, { muscles: m }).torso({ look: 12 })
  f.arms([0.12, over ? 0.66 : 0.6, 0.36], [0.6, -0.3, -1])
  f.legs([0.13, 0.06, 0.2], [0.05, 1, 0.5])
  return scene(f, [seat(f.hip, { back: false }), barbell(add(mid(f.hands), mv([0, 0, 0.03], [0, -0.055, 0.02], [0, 0.055, 0.02])), { r: 0.11, half: 0.38, inner: 0.27 })], { az: -48 })
}

function pushdown(m, load) {
  const f = new Figure([0, 0.85, -0.04], 9, { muscles: m }).torso({ look: 8 })
  const w = load === 'bar' ? 0.13 : 0.1
  f.arms(swing([w, 0.79, 0.27], [w, 1.1, 0.27], [0.1, -1, -0.6]), [0.1, 0, -1])
  f.legs(FEET, [0.1, 0, 1])
  const c = mid(f.hands)
  const top = [0, 1.86, 0.5]
  const knot = add(c, [0, 0.16, 0.02])
  const props = load === 'bar' ? [handle(f.hands, 0.08), cable(top, c)] : load === 'rope' ? [rope(knot, f.hands), cable(top, knot)] : [both(f.hands, (h) => band(h, [0, 1.8, 0.4]).map((t) => ({ ...t, loose: true })))]
  return scene(f, props, { az: -54, ...CLOSE })
}

function overheadExtension(m, load) {
  if (load === 'cable') {
    const f = new Figure([0, 0.84, 0.0], 26, { muscles: m }).torso({ look: -4 })
    f.arms(swing([0.06, 1.55, 0.47], [0.06, 1.45, 0.08], [0.45, 1, 0.5]), [0.45, 1, 0.2])
    f.legs([[0.1, 0.08, -0.36], [-0.1, 0.06, 0.24]], [[0, 0, 1], [0, 0, 1]], { toes: [[0, -0.4, 1], [0, -0.12, 1]] })
    const knot = mv([0, 1.62, 0.2], [0, 1.47, -0.14])
    return scene(f, [rope(knot, f.hands), cable([0, 1.55, -0.85], knot)], { az: -62 })
  }
  const f = new Figure(STAND, -3, { muscles: m }).torso({ look: 6 })
  f.arms(swing3([0.045, load === 'band' ? 1.62 : 1.46, load === 'band' ? -0.12 : -0.22], [0.045, 1.46, -0.22], [0.045, 1.77, -0.02]), [0.4, 1, 0.35])
  f.legs(FEET, [0.1, 0, 1])
  const c = mid(f.hands)
  const props = load === 'band' ? [band(c, [0, 0.95, -0.2], [0, 0.04, -0.06])] : [dumbbell(add(c, [0, -0.1, -0.01]), Y, { size: 1.15 })]
  return scene(f, props, { az: -64, crop: 0.62 })
}

function skullcrusher(m, load) {
  const { f, props } = lying(m, { hands: [load === 'ez' ? 0.12 : 0.17, 0.27, -0.25], to: [load === 'ez' ? 0.12 : 0.17, 0.5, -0.09], pole: [0.1, 1, 0.5] })
  props.push(load === 'ez' ? ezbar(mid(f.hands)) : dumbbells(f.hands, Z))
  return scene(f, props, { az: -58, el: 17 })
}

function kickback(m) {
  const f = new Figure([0, 0.79, -0.2], 62, { muscles: m }).torso({ look: -16 })
  f.arms([[0.17, 0.6, 0.28], swing([-0.23, 0.98, -0.36], [-0.23, 0.73, -0.06], [0, 0.4, -1])], [[0.3, 0, -1], [0, 1, -0.4]])
  f.legs([[0.1, 0.06, 0.12], [-0.1, 0.08, -0.26]], [[0, 0, 1], [0, 0, 1]])
  return scene(f, [dumbbell(f.hands[1], [0, 1, 0.1])], { az: -66, el: 17 })
}

// ---- Shoulders --------------------------------------------------------------------------------------------

function lateral(m, load) {
  const seated = load === 'machine'
  const f = new Figure(seated ? [0, 0.5, 0] : STAND, 0, { muscles: m }).torso()
  const s = f.at(0.4)
  const props = []
  if (load === 'cable') {
    f.arms([[0.17, s[1] - 0.36, 0.04], swing([-0.68, s[1] + 0.02, 0.06], [-0.14, s[1] - 0.5, 0.15], [-0.6, 0, -1])], [[1, 0, -0.4], [0, -1, -0.3]])
    props.push(cable([0.72, 0.12, 0.12], f.hands[1], { x: 0.8 }).slice(0, 2), rod(add(f.hands[1], [0, 0, -0.06]), add(f.hands[1], [0, 0, 0.06]), 0.02, PLATE), block([0.8, 1.0, 0.12], [0.045, 1.0, 0.055], { color: METAL, round: 0.02, loose: true }))
  } else if (seated) {
    f.arms(swing([0.42, s[1] + 0.0, 0.25], [0.23, s[1] - 0.27, 0.27], [0.3, -1, -0.3]), [1, 0.05, -0.4])
    props.push(seat(f.hip), [-1, 1].map((k) => [tube(mv([k * 0.31, s[1] - 0.095, -0.05], [k * 0.32, s[1] - 0.12, 0]), mv([k * 0.45, s[1] - 0.09, -0.03], [k * 0.34, s[1] - 0.26, 0.01]), 0.05, PAD), tube(mv([k * 0.42, s[1] - 0.1, -0.06], [k * 0.36, s[1] - 0.2, -0.03]), [k * 0.2, s[1] - 0.08, -0.3], 0.022, METAL)]))
  } else {
    f.arms(swing([0.66, s[1] + 0.02, 0.09], [0.26, s[1] - 0.52, 0.08], [0.3, 0, -1]), [0, -1, -0.5])
    if (load === 'dumbbells') props.push(dumbbells(f.hands, Z))
    if (load === 'band') props.push(both(f.hands, (h, k) => band([k * 0.11, 0.02, 0.05], h)))
  }
  f.legs(seated ? [0.17, 0.06, 0.36] : FEET, seated ? [0.15, 1, 0.5] : [0.1, 0, 1])
  return scene(f, props, { az: -24, el: 10 })
}

function frontRaise(m) {
  const f = new Figure(STAND, 0, { muscles: m }).torso()
  f.arms([swing([0.22, 0.73, 0.08], [0.19, 1.27, 0.53], [0.4, -1, 0]), swing([-0.19, 1.27, 0.53], [-0.22, 0.73, 0.08], [0, 0, -1])], [[0, 0, -1], [-0.4, -1, 0]])
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, [dumbbells(f.hands)], { az: -56, ...CLOSE })
}

function reverseFly(m, load) {
  if (load === 'machine') {
    const f = new Figure([0, 0.5, -0.1], 5, { muscles: m }).torso()
    const s = f.at(0.4)
    f.arms(swing([0.66, s[1] - 0.02, s[2] + 0.02], [0.13, s[1] - 0.02, s[2] + 0.5], [1, -0.3, 0]), [0.2, -0.3, -1])
    f.legs([0.17, 0.06, 0.24], [0.15, 1, 0.5])
    return scene(f, [seat(f.hip, { back: false }), block(f.at(0.28, 0.175), [0.13, 0.2, 0.035], { tilt: 5 }), block([0, 0.75, 0.3], [0.05, 0.75, 0.05], { color: METAL }), both(f.hands, (h, k) => [rod(add(h, [0, -0.08, 0]), add(h, [0, 0.08, 0]), 0.022, PLATE), tube(add(h, [0, 0.08, 0]), [k * 0.1, 1.5, 0.28], 0.022, METAL)])], { az: -150, el: 14 })
  }
  if (load === 'cable') {
    const f = new Figure(STAND, 0, { muscles: m }).torso()
    f.arms(swing([0.66, 1.24, 0.12], [0.08, 1.3, 0.52], [1, -0.4, 0]), [0.2, -0.4, -1])
    f.legs(FEET, [0.1, 0, 1])
    return scene(f, [both(f.hands, (h, k) => [cable([-k * 0.62, 1.42, 0.8], h, { tower: false }), rod(add(h, [0, -0.05, 0]), add(h, [0, 0.05, 0]), 0.02, PLATE), block([-k * 0.62, 1.0, 0.87], [0.05, 1.0, 0.04], { color: METAL, round: 0.02, loose: true })])], { az: -152, el: 10 })
  }
  const f = new Figure([0, 0.79, -0.22], 64, { muscles: m }).torso({ look: -18 })
  const s = f.at(0.4)
  f.arms(swing([0.67, s[1] - 0.05, s[2] - 0.02], [0.13, s[1] - 0.52, s[2] + 0.03], [1, 0, -0.4]), [0, 1, -0.4])
  f.legs([0.12, 0.06, 0], [0.1, 0, 1])
  return scene(f, [load === 'band' ? both(f.hands, (h, k) => band([k * 0.12, 0.02, 0.03], h)) : dumbbells(f.hands, Z)], { az: -34, el: 26 })
}

function facePull(m, load) {
  const f = new Figure([0, 0.85, -0.05], -5, { muscles: m }).torso()
  f.arms(swing([0.23, 1.45, 0.17], [0.06, 1.42, 0.41], [1, -0.4, 0]), [1, 0.05, -0.2])
  f.legs([[0.1, 0.06, 0.16], [-0.1, 0.06, -0.16]], [[0, 0, 1], [0, 0, 1]])
  const knot = mv([0, 1.45, 0.42], [0, 1.44, 0.6])
  return scene(f, load === 'band' ? [both(f.hands, (h) => band(h, [0, 1.47, 0.85]))] : [rope(knot, f.hands), cable([0, 1.5, 0.95], knot)], { az: -128, el: 12, ...CLOSE })
}

function pullApart(m) {
  const f = new Figure(STAND, 0, { muscles: m }).torso()
  f.arms(swing([0.55, 1.26, 0.3], [0.14, 1.28, 0.52], [0.6, -1, 0]), [0.3, -1, -0.4])
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, [band(f.hands[0], f.hands[1])], { az: -148, el: 16, ...CLOSE })
}

function uprightRow(m, load) {
  const f = new Figure(STAND, 0, { muscles: m }).torso()
  f.arms(swing([0.13, 1.14, 0.19], [0.16, 0.73, 0.14], [1, 0, -0.2]), [1, 0.55, 0])
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, [load === 'barbell' ? barbell(mid(f.hands), { r: 0.13, half: 0.44, inner: 0.33 }) : dumbbells(f.hands)], { az: -30, ...CLOSE })
}

function shrug(m, load) {
  const up = mv(0, 0.07)
  const f = new Figure(STAND, 4, { muscles: m, shrug: up }).torso()
  if (load === 'barbell') f.arms([0.24, 0.72 + up, 0.14], [0.2, 0, -1])
  else f.arms([0.27, 0.72 + up, 0.03], [0.2, 0, -1])
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, [load === 'barbell' ? barbell(mid(f.hands), { r: 0.17 }) : dumbbells(f.hands, Z)], { az: -140, el: 18, crop: 0.42 })
}

function externalRotation(m) {
  const f = new Figure(STAND, 0, { muscles: m }).torso()
  f.arms([[0.17, 0.92, 0.05], swing([-0.43, 0.99, 0.13], [0.02, 0.99, 0.16])], [[1, 0, -0.5], [0, -1, -0.8]])
  f.legs(FEET, [0.1, 0, 1])
  const h = f.hands[1]
  return scene(f, [cable([0.7, 0.99, 0.3], h, { tower: false }), block([0.77, 1.0, 0.3], [0.045, 1.0, 0.05], { color: METAL, round: 0.02, loose: true }), rod(add(h, [0, -0.06, 0]), add(h, [0, 0.06, 0]), 0.021, PLATE)], { az: -30, ...CLOSE })
}

// ---- Chest on its own ------------------------------------------------------------------------------------------

function butterfly(m) {
  const f = new Figure([0, 0.5, -0.12], -4, { muscles: m }).torso()
  const s = f.at(0.4)
  f.arms(swing([0.17, s[1] + 0.0, s[2] + 0.46], [0.62, s[1], s[2] + 0.18], [0.3, -0.4, -1]), [1, -0.1, 0])
  f.legs([0.18, 0.06, 0.28], [0.2, 1, 0.5])
  return scene(f, [seat(f.hip, { tilt: -4 }), both(f.hands, (h, k) => [rod(add(h, [0, -0.09, 0]), add(h, [0, 0.09, 0]), 0.022, PLATE), tube(add(h, [0, 0.09, 0]), [k * 0.42, h[1] + 0.28, 0.1], 0.022, METAL), tube([k * 0.42, h[1] + 0.28, 0.1], [k * 0.1, h[1] + 0.32, -0.32], 0.022, METAL)])], { az: -38, el: 14 })
}

function crossover(m, from) {
  const f = new Figure([0, 0.84, 0], from === 'high' ? 16 : 4, { muscles: m }).torso()
  const shut = from === 'high' ? [0.09, 0.93, 0.45] : from === 'low' ? [0.09, 1.24, 0.5] : [0.09, 1.16, 0.52]
  const open = from === 'high' ? [0.6, 1.4, 0.16] : from === 'low' ? [0.58, 0.97, 0.12] : [0.62, 1.2, 0.18]
  f.arms(swing(shut, open, [0.3, -0.6, -1]), [1, -0.1, 0])
  f.legs([[0.1, 0.08, -0.28], [-0.1, 0.06, 0.2]], [[0, 0, 1], [0, 0, 1]], { toes: [[0, -0.4, 1], [0, -0.12, 1]] })
  const y = { high: 1.75, low: 0.15 }[from]
  return scene(f, from === 'band' ? [both(f.hands, (h, k) => band(h, mv([k * 0.26, 1.14, 0.12], [k * 0.66, 1.2, 0.02]), [k * 0.75, 1.2, -0.5]))] : [both(f.hands, (h, k) => [cable([k * 0.72, y, -0.25], h, { tower: false }), rod(add(h, [0, -0.05, 0]), add(h, [0, 0.05, 0]), 0.02, PLATE), block([k * 0.8, 1.0, -0.27], [0.045, 1.0, 0.05], { color: METAL, round: 0.02, loose: true })])], { az: -32, el: 10, ...CLOSE })
}

function fly(m, kind, load) {
  const { f, props } = lying(m, { kind, hands: [0.56, 0.24, 0.06], to: [0.1, 0.49, 0.05], pole: [0.2, -1, 0], poleTo: [1, -0.6, 0] })
  if (load === 'dumbbells') props.push(dumbbells(f.hands, Z))
  else props.push(both(f.hands, (h, k) => [cable([k * 0.85, 0.12, h[2]], h, { tower: false }), rod(add(h, [0, 0, -0.05]), add(h, [0, 0, 0.05]), 0.02, PLATE)]))
  return scene(f, props, { az: -28, el: 24 })
}

function pullover(m) {
  const { f, props } = lying(m, { hands: [0.045, 0.2, -0.45], to: [0.045, 0.5, 0.02], pole: [0.8, 0.4, 0], poleTo: [0.9, 0, 0.4] })
  props.push(dumbbell(add(mid(f.hands), [0, -0.09, -0.04]), [0, 1, 0.2], { size: 1.15 }))
  return scene(f, props, { az: -62, el: 16 })
}

// ---- Legs on their own -------------------------------------------------------------------------------------------

function legExtension(m) {
  const f = new Figure([0, 0.55, -0.14], -8, { muscles: m }).torso().arms([0.23, 0.5, -0.1], [0.4, 0, -1])
  f.legs(swing([0.1, 0.63, 0.6], [0.1, 0.19, 0.24], [0.05, 1, 0.3]), [0.05, 1, 0], { toes: mv([0, 0.9, 0.5], [0, -0.1, 1]) })
  // the roll stays on the shins
  const [, y, z] = moving([0, 0.7, 0.55], (k) => add(f.feet[0], mix([0, 0.07, -0.05], [0, 0.07, 0.085], k)))
  return scene(f, [seat(f.hip, { tilt: -8 }), rod([-0.2, y, z], [0.2, y, z], 0.05, PAD), tube([0.22, y, z], [0.22, 0.42, 0.18], 0.024, METAL)], { az: -56 })
}

function legCurl(m, kind) {
  if (kind === 'lying') {
    const f = new Figure([0, 0.52, 0], 88, { muscles: m }).torso({ look: -14 }).arms([0.16, 0.3, 0.55], [0.7, 0, -1])
    f.legs(swing([0.1, 0.83, -0.4], [0.1, 0.5, -0.79]), [0, -1, -0.2], { toes: mv([0, 1, 0.2], [0, -0.7, -0.7]) })
    const [, y, z] = moving([0, 0.86, -0.465], (k) => add(f.feet[0], mix([0, 0.03, -0.065], [0, 0.09, 0.03], k)))
    return scene(f, [bench([0, 0.355, 0.03], 1.1), rod([-0.2, y, z], [0.2, y, z], 0.05, PAD), tube([0.22, y, z], [0.22, 0.42, -0.36], 0.024, METAL)], { az: -112, el: 16 })
  }
  if (kind === 'seated') {
    const f = new Figure([0, 0.58, -0.14], -10, { muscles: m }).torso().arms([0.2, 0.72, 0.2], [0.8, 0, -0.6])
    f.legs(swing([0.1, 0.27, 0.16], [0.1, 0.6, 0.63], [0.05, 1, 0]), [0.05, 1, 0.5], { toes: mv([0, -0.5, 1], [0, 0.8, 0.6]) })
    const [, y, z] = moving([0, 0.24, 0.1], (k) => add(f.feet[0], mix([0, -0.03, -0.06], [0, -0.085, -0.03], k)))
    return scene(f, [seat(add(f.hip, [0, 0, -0.13]), { tilt: -10, back: false }), block(f.at(0.28, -0.165), [0.155, 0.3, 0.035], { tilt: -10 }), rod([-0.2, y, z], [0.2, y, z], 0.05, PAD), rod([-0.2, 0.71, 0.18], [0.2, 0.71, 0.18], 0.05, PAD), tube([-0.22, y, z], [-0.22, 0.52, 0.24], 0.024, METAL)], { az: -74, el: 3 })
  }
  if (kind === 'standing') {
    const f = new Figure([0, 0.85, 0], 14, { muscles: m }).torso().arms([0.2, 0.95, 0.42], [0.4, -1, 0])
    f.legs([[0.1, 0.06, 0.02], swing([-0.1, 0.62, -0.32], [-0.1, 0.09, -0.06], [0, 0, 1])], [[0, 0, 1], [0, -1, 0.7]], { toes: [[0, -0.12, 1], mv([0, 0.5, -1], [0, -0.2, 1])] })
    const [, y, z] = moving([0, 0.66, -0.395], (k) => add(f.feet[1], mix([0, 0.04, -0.075], [0, 0.05, -0.085], k)))
    return scene(f, [block([0, 0.68, 0.17], [0.18, 0.05, 0.035]), rod([-0.25, 0.95, 0.45], [0.25, 0.95, 0.45], 0.022, PLATE), block([0, 0.5, 0.45], [0.045, 0.5, 0.045], { color: METAL }), rod([-0.2, y, z], [-0.02, y, z], 0.05, PAD)], { az: -104 })
  }
  if (kind === 'band') {
    const f = new Figure([0, 0.115, 0], 90, { muscles: m }).torso({ look: -26 }).arms([0.13, 0.05, 0.62], [1, 0, -0.3])
    f.legs(swing([0.09, 0.46, -0.35], [0.09, 0.1, -0.78]), [0, -1, -0.3], { toes: mv([0, 1, 0.1], [0, -0.4, -1]) })
    const [, y, z] = moving([0, 0.44, -0.41], (k) => add(f.feet[0], mix([0, -0.02, -0.06], [0, 0.01, -0.07], k)))
    return scene(f, [band([-0.12, y, z], [0.12, y, z]), both([[0.12, y, z], [-0.12, y, z]], (h, k) => band(h, [k * 0.06, 0.05, -0.95]))], { az: -108, el: 20 })
  }
  // Kneeling and lowering the body: on the floor or on the bench made for it.
  const y = kind === 'nordic' ? 0 : 0.42
  // everything above the knees turns as one piece
  const lean = mv(38, 4, 66)
  const f = new Figure(moving([0, 0.39 + y, 0.21], () => [0, 0.065 + y + 0.4 * Math.cos(rad(lean)), -0.02 + 0.4 * Math.sin(rad(lean))]), lean, { muscles: m }).torso({ look: -10 })
  f.arms(f.at(0.33, 0.17, 0.1), [1, -0.8, 0])
  f.legs([0.09, 0.07 + y, -0.42], [0, -1, 0.55], { toes: [0, -0.35, -1] })
  return scene(f, kind === 'nordic' ? [rod([-0.2, 0.15, -0.36], [0.2, 0.15, -0.36], 0.045, PAD), [-1, 1].map((k) => rod([k * 0.2, 0.15, -0.36], [k * 0.2, 0, -0.36], 0.022))] : [tube([-0.16, 0.36, 0], [0.16, 0.36, 0], 0.09, PAD), tube([0, 0.33, 0], [0, 0.02, 0.05], 0.03, METAL), tube([0, 0.03, 0.16], [0, 0.03, -0.56], 0.026, METAL), rod([-0.18, 0.58, -0.36], [0.18, 0.58, -0.36], 0.045, PAD), block([0, 0.44, -0.55], [0.18, 0.13, 0.02], { color: METAL }), tube([0, 0.4, -0.55], [0, 0.03, -0.55], 0.026, METAL)], { az: -100 })
}

function cableKickback(m) {
  const f = new Figure([0, 0.84, 0], 26, { muscles: m }).torso().arms([0.17, 0.98, 0.5], [0.4, -1, 0])
  f.legs([[0.1, 0.06, 0.04], mv([-0.1, 0.42, -0.62], [-0.1, 0.13, 0.06])], [[0, 0, 1], [0, 0.2, 1]], { toes: [[0, -0.12, 1], mv([0, -1, 0.1], [0, -0.3, 1])] })
  return scene(f, [cable([0, 0.12, 0.75], moving([-0.1, 0.42, -0.58], () => add(f.feet[1], [0, 0, 0.04]))), rod([-0.22, 0.98, 0.53], [0.22, 0.98, 0.53], 0.022, PLATE)], { az: -108 })
}

function calves(m, load) {
  if (load === 'seated') {
    const f = new Figure([0, 0.55, -0.16], 4, { muscles: m }).torso().arms([0.17, 0.72, 0.18], [0.7, 0, -1])
    const low = mv(0, -0.09)
    f.legs([0.11, 0.21 + low, 0.17], [0.03, 1, 0.5], { toes: mv([0, -0.75, 1], [0, 0.05, 1]) })
    return scene(f, [seat(f.hip, { back: false }), block([0, 0.68 + low, 0.17], [0.2, 0.045, 0.075]), tube([0.23, 0.68 + low, 0.17], [0.23, 0.35, 0.62], 0.024, METAL), rod([0.2, 0.42 + low * 0.3, 0.52], [0.27, 0.42 + low * 0.3, 0.52], 0.14, PLATE), block([0, 0.04, 0.3], [0.2, 0.04, 0.07], { color: METAL })], { az: -112 })
  }
  const up = mv(0.12, 0.015)
  const single = load === 'single'
  const f = new Figure([0, 0.855 + up, 0], 2, { muscles: m }).torso()
  const props = [block([0, 0.03, 0.1], [0.26, 0.03, 0.08], { color: METAL })]
  if (load === 'barbell') {
    const c = f.at(0.435, -0.125)
    f.arms(add(c, [0.29, 0, 0]), [0.25, -1, -0.7])
    props.push(barbell(c))
  } else if (load === 'machine') {
    f.arms(f.at(0.44, 0.13, 0.23), [0.6, -1, 0.3])
    props.push([-1, 1].map((k) => [tube(f.at(0.5, 0.1, k * 0.15), f.at(0.5, -0.12, k * 0.15), 0.045, PAD), tube(f.at(0.51, 0.1, k * 0.15), f.at(0.51, 0.42, k * 0.15), 0.022, METAL)]), block([0, 0.78, 0.5], [0.06, 0.78, 0.05], { color: METAL }))
  } else if (load === 'dumbbells') {
    f.arms([0.28, 0.73 + up, 0], [0.2, 0, -1])
    props.push(dumbbells(f.hands, Z))
  } else if (load === 'band') {
    f.arms(f.at(0.4, 0.12, 0.2), [0.5, -1, 0.2])
    props.push(both(f.hands, (h, k) => band([k * 0.11, 0.07, 0.1], h)))
  } else f.arms([[0.17, 0.86 + up, 0.05], [-0.17, 0.86 + up, 0.05]], [[1, 0, -0.6], [-1, 0, -0.6]])
  f.legs(single ? [[0.09, 0.3 + up, -0.3], [-0.06, 0.06 + up, 0]] : [0.1, 0.06 + up, 0], single ? [[0, -0.2, 1], [0, 0, 1]] : [0, 0, 1], { toes: single ? [[0, -0.8, -0.6], mv([0, -0.75, 1], [0, 0.12, 1])] : mv([0, -0.75, 1], [0, 0.12, 1]) })
  return scene(f, props, { az: -118, el: 10 })
}

function hipMachine(m, wide) {
  const f = new Figure([0, 0.5, -0.12], -12, { muscles: m }).torso().arms([0.22, 0.48, 0.0], [0.5, 0, -1])
  f.legs(wide ? mv([0.42, 0.14, 0.22], [0.16, 0.14, 0.32]) : mv([0.2, 0.14, 0.32], [0.42, 0.14, 0.22]), wide ? mv([0.9, 1, 0.4], [0.15, 1, 0.5]) : mv([0.3, 1, 0.5], [0.9, 1, 0.4]), { toes: wide ? mv([0.5, -0.1, 1], [0.1, -0.1, 1]) : mv([0.1, -0.1, 1], [0.5, -0.1, 1]) })
  const turn = wide ? mv(28, 6) : mv(12, 28)
  const pads = f.knees.map((k, i) => {
    const s = i ? -1 : 1
    const side = (wide ? 0.1 : -0.085) * s
    return [block(add(k, [side, 0.0, -0.02]), [0.03, 0.08, 0.1], { turn: s * turn }), tube(add(k, [side, -0.06, 0]), [s * 0.1, 0.3, 0.02], 0.022, METAL)]
  })
  return scene(f, [seat(f.hip, { tilt: -12 }), pads], { az: -14, el: 22 })
}

// ---- Core --------------------------------------------------------------------------------------------------------------

function crunch(m, kind) {
  if (kind === 'reverse') {
    const f = new Figure(mv([0, 0.17, 0], [0, 0.12, 0], [0, 0.27, -0.03]), mv(-97, -90, -113), { muscles: m }).torso({ look: mv(8, 6, 24) }).arms([0.24, 0.05, -0.02], [0.5, 1, 0])
    f.legs(mv([0.08, 0.6, 0.12], [0.08, 0.44, 0.42], [0.08, 0.68, -0.06]), [0, 0.7, -1], { toes: [0, 0.6, 1] })
    return scene(f, [], { az: -62, el: 16 })
  }
  if (kind === 'deadbug') {
    const f = new Figure([0, 0.12, 0], -90, { muscles: m }).torso({ look: 6 })
    f.arms([swing([0.19, 0.64, -0.38], [0.2, 0.28, -0.85]), swing([-0.2, 0.28, -0.85], [-0.19, 0.64, -0.38])], [[1, 0, 0], [-1, 0, 0]])
    f.legs([mv([0.1, 0.22, 0.78], [0.1, 0.5, 0.38]), mv([-0.1, 0.5, 0.38], [-0.1, 0.22, 0.78])], [[0, 1, 0], [0, 1, 0]], { toes: [mv([0, 1, 0.3], [0, 0.5, 1]), mv([0, 0.5, 1], [0, 1, 0.3])] })
    return scene(f, [], { az: -62, el: 20 })
  }
  const f = new Figure([0, 0.115, 0], mv(-84, -89), { muscles: m, bend: mv(42, 6) }).torso({ look: mv(10, 6) })
  f.arms(add(f.head, [0.1, -0.03, -0.07]), [1, 0.2, 0.3])
  f.legs([0.11, 0.06, 0.4], [0.1, 1, 0], { toes: [0.05, -0.1, 1] })
  return scene(f, [], { az: -62, el: 14 })
}

function hangingRaise(m) {
  const f = new Figure([0, 0.98, 0], -4, { muscles: m }).torso().arms([0.24, 1.9, 0.0], [1, 0, 0.2])
  f.legs(swing([0.07, 1.06, 0.76], [0.07, 0.19, 0.04], [0, 0, 1]), [0, 1, 0.2], { toes: mv([0, 0.8, 0.8], [0, -0.8, 0.8]) })
  return scene(f, [rod([-0.45, 1.94, 0], [0.45, 1.94, 0], 0.026)], { az: -54, el: 8, floor: moving(0.35, () => 0) })
}

function roller(m) {
  // the knees stay, the body opens over them
  const lean = mv(25, -14, 34)
  const hip = moving([0, 0.44, 0.02], () => [0, 0.079 + 0.4 * Math.cos(rad(lean)), -0.15 + 0.4 * Math.sin(rad(lean))])
  const f = new Figure(hip, mv(72, 62, 76), { muscles: m }).torso({ look: -12 }).arms([0.11, 0.13, mv(0.76, 0.21, 0.88)], [0.6, 0.4, -1])
  f.legs([0.1, 0.07, -0.55], [0, -1, 0.5], { toes: [0, -0.4, -1] })
  const c = moving([0, 0.13, 0.78], () => [0, 0.13, f.hands[0][2] + 0.02])
  return scene(f, [rod(add(c, [-0.18, 0, 0]), add(c, [0.18, 0, 0]), 0.024), rod(add(c, [-0.045, 0, 0]), add(c, [0.045, 0, 0]), 0.125, PLATE), rod(add(c, [-0.05, 0, 0]), add(c, [0.05, 0, 0]), 0.05, HOT)], { az: -62, el: 16 })
}

function twist(m) {
  const f = new Figure([0, 0.12, -0.08], -32, { muscles: m, turn: mv(30, -30) }).torso().arms([mv([0.27, 0.34, 0.08], [-0.2, 0.37, 0.13]), mv([0.2, 0.37, 0.13], [-0.27, 0.34, 0.08])].map((h) => add(h, [0, 0.03 * hop(), 0.08 * hop()])), [mv([0.7, 0, -1], [0.4, -1, 0.4]), mv([-0.4, -1, 0.4], [-0.7, 0, -1])])
  f.legs([0.08, 0.24, 0.5], [0.1, 1, 0], { toes: [0, 0.3, 1] })
  return scene(f, [], { az: -66, el: 20 })
}

/** Held, not moved: only the breath. */
function plank(m, side) {
  if (side) {
    const f = new Figure(mv([0, 0.38, 0], [0, 0.387, 0]), 0, { muscles: m, roll: 72 }).torso()
    f.arms([[0.4, 0.05, 0.24], [-0.06, 0.52, 0.02]], [[0.2, -1, -0.4], [0, 1, -0.2]])
    f.legs([[-0.72, 0.09, 0.03], [-0.74, 0.2, -0.02]], [[0, 0, 1], [0, 0, 1]], { toes: [0, 0.05, 1] })
    return scene(f, [], { az: -12, el: 12 })
  }
  const f = new Figure(mv([0, 0.32, 0], [0, 0.327, 0]), 84, { muscles: m }).torso({ look: -14 }).arms([0.13, 0.05, 0.63], [0.1, -1, -0.5])
  f.legs([0.08, 0.11, -0.75], [0, -1, 1], { toes: [0, -1, 0.5] })
  return scene(f, [], { az: -74, el: 3 })
}

function cableCrunch(m) {
  const f = new Figure([0, 0.46, -0.12], mv(34, 10), { muscles: m, bend: mv(34, 4) }).torso({ look: mv(14, 4) })
  f.arms(add(f.head, [0.12, 0.05, 0.04]), [0.9, -0.6, 0.5])
  f.legs([0.1, 0.07, -0.44], [0, -1, 0.6], { toes: [0, -0.35, -1] })
  const knot = add(f.head, [0, 0.26, 0.12])
  return scene(f, [rope(knot, f.hands), cable([0, 1.65, 0.75], knot)], { az: -62 })
}

function pallof(m) {
  const f = new Figure([0, 0.8, 0], 2, { muscles: m }).torso().arms(swing([0.04, 1.08, 0.53], [0.04, 1.1, 0.2], [1, -0.5, -0.2]), [1, -0.4, 0])
  f.legs([0.17, 0.06, 0], [0.15, 0, 1], { toes: [0.2, -0.12, 1] })
  const c = mid(f.hands)
  return scene(f, [cable([0.75, 1.08, 0.5], c, { tower: false }), block([0.82, 1.0, 0.5], [0.045, 1.0, 0.05], { color: METAL, round: 0.02, loose: true }), rod(add(c, [0, -0.06, 0.02]), add(c, [0, 0.06, 0.02]), 0.021, PLATE)], { az: -36, ...CLOSE })
}

function abMachine(m) {
  const f = new Figure([0, 0.5, -0.14], mv(12, -5), { muscles: m, bend: mv(26, 0) }).torso({ look: mv(8, 2) })
  f.arms(f.at(0.47, 0.16, 0.17), [0.5, -1, 0.5])
  f.legs([0.14, 0.1, 0.24], [0.1, 1, 0.5])
  return scene(f, [seat(f.hip, { tilt: -6 }), both(f.hands, (h, k) => tube(add(h, [0, 0.05, 0]), add(h, [0, -0.07, 0.02]), 0.024, PLATE)), both(f.hands, (h, k) => tube(add(h, [k * 0.02, 0.05, -0.02]), [k * 0.2, 1.08, -0.38], 0.022, METAL)), rod([-0.2, 0.16, 0.18], [0.2, 0.16, 0.18], 0.045, PAD)], { az: -56 })
}

// ---- The list ------------------------------------------------------------------------------------------------------------

export const POSES = {
  Barbell_Glute_Bridge: (m) => bridge(m, { load: 'barbell' }),
  Barbell_Hip_Thrust: (m) => thrust(m, 'barbell'),
  Single_Leg_Glute_Bridge: (m) => bridge(m, { single: true }),
  Butt_Lift_Bridge: (m) => bridge(m),
  Pull_Through: (m) => hinge(m, 'cable'),
  dumbbell_hip_thrust: (m) => thrust(m, 'dumbbell'),
  machine_hip_thrust: (m) => thrust(m, 'machine'),
  Band_Good_Morning: (m) => hinge(m, 'band'),
  'Stiff-Legged_Barbell_Deadlift': (m) => hinge(m, 'barbell', { tilt: 80, stiff: true }),
  Good_Morning: (m) => hinge(m, 'back'),
  Romanian_Deadlift: (m) => hinge(m, 'barbell', { tilt: 60 }),
  Sumo_Deadlift: (m) => deadlift(m, 'sumo'),
  single_leg_rdl: singleLegHinge,
  'Stiff-Legged_Dumbbell_Deadlift': (m) => hinge(m, 'dumbbells', { tilt: 78, stiff: true }),
  kettlebell_swing: kettlebell,
  Barbell_Deadlift: (m) => deadlift(m, 'floor'),
  Rack_Pulls: (m) => deadlift(m, 'rack'),
  Hyperextensions_Back_Extensions: hyperextension,
  Trap_Bar_Deadlift: (m) => deadlift(m, 'trap'),

  Leverage_Iso_Row: (m) => machineRow(m),
  band_row: bandRow,
  Bent_Over_Barbell_Row: (m) => row(m, 'barbell'),
  'Reverse_Grip_Bent-Over_Rows': (m) => row(m, 'barbell', { grip: 0.18, tilt: 48 }),
  pendlay_row: (m) => row(m, 'barbell', { tilt: 82, low: true }),
  'T-Bar_Row_with_Handle': (m) => row(m, 'tbar', { grip: 0.1, tilt: 52 }),
  Inverted_Row_with_Straps: invertedRow,
  'Seated_One-arm_Cable_Pulley_Rows': (m) => cableRow(m, { one: true }),
  Seated_Cable_Rows: (m) => cableRow(m),
  'One-Arm_Dumbbell_Row': oneArmRow,
  Dumbbell_Incline_Row: (m) => inclineRow(m, 'dumbbells'),
  'Bent_Over_Two-Dumbbell_Row': (m) => row(m, 'dumbbells', { grip: 0.24 }),
  Leverage_High_Row: (m) => machineRow(m, { high: true }),
  'Lying_T-Bar_Row': (m) => inclineRow(m, 'bar'),
  Smith_Machine_Bent_Over_Row: (m) => row(m, 'smith'),

  'Bench_Press_-_With_Bands': (m) => standingPush(m, 'band'),
  'Barbell_Bench_Press_-_Medium_Grip': (m) => press(m, 'flat', 'barbell'),
  Decline_Barbell_Bench_Press: (m) => press(m, 'decline', 'barbell'),
  'Barbell_Incline_Bench_Press_-_Medium_Grip': (m) => press(m, 'incline', 'barbell'),
  'Dips_-_Chest_Version': (m) => dips(m, { lean: 28 }),
  Pushups: (m) => pushup(m),
  'Push-Ups_With_Feet_Elevated': (m) => pushup(m, 'feet'),
  'Incline_Push-Up': (m) => pushup(m, 'hands'),
  Cable_Chest_Press: (m) => standingPush(m, 'cable'),
  Dumbbell_Bench_Press: (m) => press(m, 'flat', 'dumbbells'),
  Dumbbell_Bench_Press_with_Neutral_Grip: (m) => press(m, 'flat', 'neutral'),
  Decline_Dumbbell_Bench_Press: (m) => press(m, 'decline', 'dumbbells'),
  Incline_Dumbbell_Press: (m) => press(m, 'incline', 'dumbbells'),
  Machine_Bench_Press: (m) => machinePress(m),
  Leverage_Chest_Press: (m) => machinePress(m, { plates: true }),
  Leverage_Incline_Chest_Press: (m) => machinePress(m, { plates: true, up: 0.5, tilt: -24 }),
  Smith_Machine_Bench_Press: (m) => press(m, 'flat', 'smith'),
  Smith_Machine_Incline_Bench_Press: (m) => press(m, 'incline', 'smith'),
  'Close-Grip_Barbell_Bench_Press': (m) => press(m, 'flat', 'barbell', { grip: 0.12 }),
  Floor_Press: (m) => press(m, 'floor', 'barbell', { grip: 0.2 }),
  'Dips_-_Triceps_Version': (m) => dips(m, { lean: 3 }),
  Dumbbell_Floor_Press: (m) => press(m, 'floor', 'neutral', { grip: 0.18 }),
  Dip_Machine: (m) => dips(m, { machine: true }),

  Thigh_Abductor: (m) => hipMachine(m, true),
  Ab_Roller: roller,
  Hanging_Leg_Raise: hangingRaise,
  Crunches: (m) => crunch(m),
  Dead_Bug: (m) => crunch(m, 'deadbug'),
  Reverse_Crunch: (m) => crunch(m, 'reverse'),
  Russian_Twist: twist,
  Side_Bridge: (m) => plank(m, true),
  Plank: (m) => plank(m),
  Cable_Crunch: cableCrunch,
  Pallof_Press: pallof,
  Ab_Crunch_Machine: abMachine,
  Thigh_Adductor: (m) => hipMachine(m, false),

  band_curl: (m) => curl(m, 'band'),
  Reverse_Barbell_Curl: (m) => curl([...m, 'forearms'], 'barbell'),
  Barbell_Curl: (m) => curl(m, 'barbell'),
  Preacher_Curl: (m) => preacher(m, 'barbell'),
  Standing_Biceps_Cable_Curl: (m) => curl(m, 'bar'),
  'Cable_Hammer_Curls_-_Rope_Attachment': (m) => curl(m, 'rope'),
  Hammer_Curls: (m) => curl(m, 'hammer'),
  Concentration_Curls: concentration,
  Dumbbell_Bicep_Curl: (m) => curl(m, 'dumbbells'),
  Incline_Dumbbell_Curl: inclineCurl,
  Spider_Curl: spider,
  'EZ-Bar_Curl': (m) => curl(m, 'ez'),
  Machine_Preacher_Curls: (m) => preacher(m, 'machine'),

  'Calf_Raises_-_With_Bands': (m) => calves(m, 'band'),
  Standing_Barbell_Calf_Raise: (m) => calves(m, 'barbell'),
  single_leg_calf_raise: (m) => calves(m, 'single'),
  Standing_Dumbbell_Calf_Raise: (m) => calves(m, 'dumbbells'),
  Calf_Press_On_The_Leg_Press_Machine: (m) => legPress(m, { calf: true }),
  Seated_Calf_Raise: (m) => calves(m, 'seated'),
  Standing_Calf_Raises: (m) => calves(m, 'machine'),

  'Cross_Over_-_With_Bands': (m) => crossover(m, 'band'),
  Cable_Crossover: (m) => crossover(m, 'high'),
  Low_Cable_Crossover: (m) => crossover(m, 'low'),
  Flat_Bench_Cable_Flyes: (m) => fly(m, 'flat', 'cable'),
  Incline_Cable_Flye: (m) => fly(m, 'incline', 'cable'),
  Dumbbell_Flyes: (m) => fly(m, 'flat', 'dumbbells'),
  Incline_Dumbbell_Flyes: (m) => fly(m, 'incline', 'dumbbells'),
  'Straight-Arm_Dumbbell_Pullover': pullover,
  Butterfly: butterfly,

  'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench': (m) => wrist(m),
  'Palms-Down_Wrist_Curl_Over_A_Bench': (m) => wrist(m, true),
  'One-Legged_Cable_Kickback': cableKickback,
  band_leg_curl: (m) => legCurl(m, 'band'),
  Natural_Glute_Ham_Raise: (m) => legCurl(m, 'nordic'),
  Lying_Leg_Curls: (m) => legCurl(m, 'lying'),
  Seated_Leg_Curl: (m) => legCurl(m, 'seated'),
  Standing_Leg_Curl: (m) => legCurl(m, 'standing'),
  Glute_Ham_Raise: (m) => legCurl(m, 'bench'),
  'Straight-Arm_Pulldown': straightArm,
  Leg_Extensions: legExtension,

  Band_Pull_Apart: pullApart,
  band_face_pull: (m) => facePull(m, 'band'),
  'Back_Flyes_-_With_Bands': (m) => reverseFly(m, 'band'),
  'Lateral_Raise_-_With_Bands': (m) => lateral(m, 'band'),
  Upright_Barbell_Row: (m) => uprightRow(m, 'barbell'),
  External_Rotation_with_Cable: externalRotation,
  Face_Pull: (m) => facePull(m, 'cable'),
  Cable_Rear_Delt_Fly: (m) => reverseFly(m, 'cable'),
  Cable_Seated_Lateral_Raise: (m) => lateral(m, 'cable'),
  Front_Dumbbell_Raise: frontRaise,
  Reverse_Flyes: (m) => reverseFly(m, 'dumbbells'),
  Side_Lateral_Raise: (m) => lateral(m, 'dumbbells'),
  Reverse_Machine_Flyes: (m) => reverseFly(m, 'machine'),
  machine_lateral_raise: (m) => lateral(m, 'machine'),
  Barbell_Shrug: (m) => shrug(m, 'barbell'),
  Standing_Dumbbell_Upright_Row: (m) => uprightRow(m, 'dumbbells'),
  Dumbbell_Shrug: (m) => shrug(m, 'dumbbells'),

  band_pushdown: (m) => pushdown(m, 'band'),
  band_overhead_triceps: (m) => overheadExtension(m, 'band'),
  Bench_Dips: benchDips,
  Triceps_Pushdown: (m) => pushdown(m, 'bar'),
  'Triceps_Pushdown_-_Rope_Attachment': (m) => pushdown(m, 'rope'),
  Cable_Rope_Overhead_Triceps_Extension: (m) => overheadExtension(m, 'cable'),
  Lying_Dumbbell_Tricep_Extension: (m) => skullcrusher(m, 'dumbbells'),
  Tricep_Dumbbell_Kickback: kickback,
  Standing_Dumbbell_Triceps_Extension: (m) => overheadExtension(m, 'dumbbell'),
  'EZ-Bar_Skullcrusher': (m) => skullcrusher(m, 'ez'),
  Machine_Triceps_Extension: (m) => machinePress(m, { triceps: true }),

  'Squats_-_With_Bands': (m) => squat(m, 'band'),
  Barbell_Lunge: (m) => lunge(m, 'barbell', { step: 'front' }),
  Box_Squat: (m) => squat(m, 'box'),
  Front_Barbell_Squat: (m) => squat(m, 'front'),
  Barbell_Walking_Lunge: (m) => lunge(m, 'barbell', { tall: 0.07, step: 'rear' }),
  Barbell_Squat: (m) => squat(m, 'barbell'),
  bodyweight_reverse_lunge: (m) => lunge(m, 'chest', { tilt: 14, step: 'rear' }),
  Bodyweight_Squat: (m) => squat(m, 'hands'),
  bodyweight_split_squat: (m) => lunge(m, 'hips'),
  Dumbbell_Lunges: (m) => lunge(m, 'dumbbells', { step: 'front' }),
  Dumbbell_Rear_Lunge: (m) => lunge(m, 'dumbbells', { tilt: 18, step: 'rear' }),
  bulgarian_split_squat: (m) => lunge(m, 'dumbbells', { rear: 'bench', tilt: 14 }),
  Goblet_Squat: (m) => squat(m, 'goblet'),
  Dumbbell_Squat: (m) => squat(m, 'dumbbells'),
  Split_Squat_with_Dumbbells: (m) => lunge(m, 'dumbbells', { tilt: 2 }),
  Dumbbell_Step_Ups: (m) => lunge(m, 'dumbbells', { rear: 'box', tilt: 10, tall: 0.32 }),
  Leg_Press: (m) => legPress(m),
  leg_press_single_leg: (m) => legPress(m, { single: true }),
  Hack_Squat: hack,
  Smith_Machine_Squat: (m) => squat(m, 'smith'),

  'Band_Assisted_Pull-Up': (m) => pullup(m, { extra: 'band' }),
  band_lat_pulldown: (m) => pulldown(m, { grip: 0.24, kind: 'band' }),
  Pullups: (m) => pullup(m),
  'Chin-Up': (m) => pullup(m, { grip: 0.14, under: true }),
  Weighted_Pull_Ups: (m) => pullup(m, { extra: 'plate' }),
  One_Arm_Lat_Pulldown: (m) => pulldown(m, { grip: 0.2, one: true }),
  'Close-Grip_Front_Lat_Pulldown': (m) => pulldown(m, { grip: 0.1 }),
  'Wide-Grip_Lat_Pulldown': (m) => pulldown(m),
  Underhand_Cable_Pulldowns: (m) => pulldown(m, { grip: 0.19 }),
  'V-Bar_Pulldown': (m) => pulldown(m, { grip: 0.05, kind: 'v' }),
  assisted_pull_up_machine: (m) => pullup(m, { extra: 'machine' }),

  'Shoulder_Press_-_With_Bands': (m) => overhead(m, 'band'),
  landmine_press: landmine,
  Push_Press: (m) => overhead(m, 'barbell', { dip: 0.13 }),
  Seated_Barbell_Military_Press: (m) => overhead(m, 'barbell', { seated: true }),
  Standing_Military_Press: (m) => overhead(m, 'barbell'),
  'Handstand_Push-Ups': handstand,
  pike_push_up: (m) => pushup(m, 'pike'),
  Arnold_Dumbbell_Press: (m) => overhead(m, 'arnold', { seated: true }),
  Dumbbell_Shoulder_Press: (m) => overhead(m, 'dumbbells', { seated: true }),
  Standing_Dumbbell_Press: (m) => overhead(m, 'dumbbells'),
  Machine_Shoulder_Military_Press: (m) => overhead(m, 'machine', { seated: true }),
  Smith_Machine_Overhead_Shoulder_Press: (m) => overhead(m, 'smith', { seated: true }),
}

/**
 * The scene of an exercise: as pictured, or at `k` (0 to 1) between the ends of its movement.
 * `id` is the library id without its prefix.
 */
export function pose(id, muscles, k = null) {
  K = k
  try {
    return POSES[id]?.(muscles) ?? null
  } finally {
    K = null
  }
}
