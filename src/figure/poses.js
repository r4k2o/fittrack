// One scene per exercise: how the athlete stands, what he holds or sits in, and the side it is
// best seen from. Exercises that share a movement share its function.
//
// Every scene also knows how it moves. `K` runs from 0 to 1 between the two ends of the
// movement; without it the scene is the picture (scripts/build-exercise-icons.mjs).
// `mv(a, b)` goes from the pictured value to the other end. Where the picture shows the
// middle of the movement, `mv(picture, a, b)` names both ends. `swing` does the same for a
// hand or an ankle that turns around its elbow or knee.
//
// Where the body ends, from the line it is thought around: back 0.10 behind, chest 0.13 in
// front, the seat 0.10 below the hips, a sole 0.06 below the point an ankle is given.

import { Figure, turnTo } from './figure.js'
import { ACCENT, add, band, barbell, beam, bench, block, cable, CUSHION, cushion, DARK, dumbbell, ezbar, FRAME, gallows, ground, handle, kettlebell, lerp, loaded, mat, mul, norm, pipe, plinth, posts, pulled, ring, rod, roll, rope, RUBBER, seat, smith, stack, STEEL, stirrup, tube } from './gear.js'

let K = null

const mix = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : a.map((v, i) => mix(v, b[i], t)))
const mv = (picture, a, b) => (K == null ? picture : b === undefined ? mix(picture, a, K) : mix(a, b, K))
const swing = (from, to, poleTo) => (K == null ? from : { from, to, k: K, poleTo })
/** A direction that turns into another. */
const turn = (from, to) => (K == null ? from : turnTo(norm(from), norm(to), K))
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
const SIDES = [-1, 1]
const STAND = [0, 0.876, 0]
const FEET = [0.11, 0.06, 0]
/** A hand that lies on the floor or a bench, fingers ahead. */
const DOWN = { palm: [0, -1, 0], fingers: [0.1, 0, 1] }
const mid = (h) => lerp(h[0], h[1], 0.5)
const both = (hands, make) => hands.flatMap((h, i) => make(h, i ? -1 : 1))
const dumbbells = (hands, axis = X, o) => both(hands, (h) => dumbbell(h, axis, o))
const scene = (fig, props = [], view = {}) => {
  const shapes = props.flat(9)
  return { body: fig.stance(shapes), shapes, ...view }
}
/** Where the bar lies on the shoulders, behind and in front. */
const onBack = (f) => f.at(0.458, -0.098)
const onFront = (f) => f.at(0.452, 0.118)
/** The way a foot points and what is square to its sole. */
const sole = (toes) => {
  const a = Math.atan2(toes[1], toes[2]) + 0.1194
  return { ahead: [0, Math.sin(a), Math.cos(a)], up: [0, Math.cos(a), -Math.sin(a)], tilt: (-a * 180) / Math.PI }
}
/** A plate against the soles of the feet; `size` is half of it. */
const footplate = (foot, toes, size, more = {}) => {
  const { ahead, up, tilt } = sole(toes)
  return block([0, foot[1] + ahead[1] * 0.06 - up[1] * (0.058 + size[1]), foot[2] + ahead[2] * 0.06 - up[2] * (0.058 + size[1])], size, { tilt, color: DARK, ...more })
}

/** Standing arm and shoulder work: from the knees up, so the arms stay readable. */
const CLOSE = { crop: 0.5 }

// ---- Squats and lunges -----------------------------------------------------------------------

function squat(load, view = {}) {
  const tilt = mv({ front: 18, goblet: 20, hands: 36, smith: 24, box: 34 }[load] ?? 33, 3)
  const f = new Figure(mv([0, 0.47, load === 'smith' ? -0.17 : -0.24], [0, 0.86, -0.01]), tilt).head(-tilt * 0.6)
  const props = []
  if (load === 'front') {
    const c = onFront(f)
    f.arms(add(c, [0.2, 0, 0]), [0.05, 0.1, 1])
    props.push(barbell(c))
  } else if (load === 'goblet') {
    const c = f.at(0.33, 0.235)
    f.arms(add(c, [0.05, 0.045, -0.02]), [0.35, -1, 0.1], { flat: [{ palm: [-1, 0.5, 0], fingers: [0, 0.8, 0.6] }, { palm: [1, 0.5, 0], fingers: [0, 0.8, 0.6] }] })
    props.push(dumbbell(c, Y, { size: 1.15 }))
  } else if (load === 'hands') f.arms(mv([0.1, 0.92, 0.52], [0.1, 1.08, 0.4]), [0.4, -1, 0])
  else if (load === 'dumbbells') {
    f.arms(mv([0.29, 0.28, 0.02], [0.28, 0.7, 0.02]), [0.2, 0, -1])
    props.push(dumbbells(f.hands, Z))
  } else if (load === 'band') {
    f.arms(f.at(0.42, 0.17, 0.23), [0.5, -1, 0.2])
    props.push(both(f.hands, (h, s) => pulled(h, X, [s * 0.19, 0.01, 0.03])))
  } else {
    const c = onBack(f)
    f.arms(add(c, [0.31, 0, 0]), [0.25, -1, -0.7])
    props.push(load === 'smith' ? smith(c) : barbell(c))
    if (load === 'box') props.push(plinth([0, 0.17, -0.31], [0.21, 0.17, 0.17]))
  }
  f.legs([0.18, 0.06, load === 'smith' ? 0.08 : 0], [0.35, 0, 1], { toes: [0.35, -0.12, 1] })
  return scene(f, props, { az: -48, ...view })
}

function hack() {
  const lean = -28
  const along = (k) => [0, k * Math.cos(rad(lean)), k * Math.sin(rad(lean))]
  const up = moving(0, (k) => 0.24 * k)
  const f = new Figure(add([0, 0.5, -0.02], along(up)), lean).head(12)
  f.arms(f.at(0.42, 0.13, 0.25), [0.6, -1, 0.3], { thumb: 'up' })
  const foot = [0.16, 0.14, 0.36]
  const toes = [0.2, 0.32, 1]
  f.legs(foot, [0.3, 0.5, 1], { toes })
  const rail = (k, s) => add(add([s * 0.24, 0.5, -0.02], along(k)), mul([0, -Math.sin(rad(lean)), Math.cos(rad(lean))], -0.23))
  return scene(f, [
    cushion(f.at(0.24, -0.124), [0.165, 0.34, 0.034], { tilt: lean }),
    cushion(f.at(0.66, -0.12), [0.11, 0.07, 0.025], { tilt: lean }),
    SIDES.map((s) => [
      rod(f.at(0.53, 0.06, s * 0.135), f.at(0.53, -0.13, s * 0.135), 0.046, CUSHION, { finish: 'pad' }),
      beam(f.at(0.53, -0.12, s * 0.135), f.at(-0.1, -0.2, s * 0.15), { w: 0.02 }),
      rod(f.at(0.36, 0.13, s * 0.25), f.at(0.49, 0.13, s * 0.25), 0.0145, RUBBER, { grip: true }),
      tube(f.at(0.36, 0.13, s * 0.25), f.at(0.36, -0.2, s * 0.2), 0.014, FRAME),
      beam(f.at(0.3, -0.2, s * 0.13), f.at(0.3, -0.2, s * 0.27), { w: 0.02 }),
      loaded(f.at(0.3, -0.2, s * 0.27), [s, 0, 0], 0.17, 2),
      // the rails the sled runs on
      rod(rail(-0.42, s), rail(0.92, s), 0.021, STEEL),
      beam([s * 0.24, 0.05, rail(0.9, s)[2]], rail(0.9, s), { w: 0.026 }),
      ground([s * 0.24, rail(0.9, s)[2] - 0.05], [s * 0.24, 0.62]),
    ]),
    beam(rail(0.92, -1), rail(0.92, 1)),
    footplate(foot, toes, [0.3, 0.012, 0.2]),
    beam([-0.24, 0.05, 0.5], [0.24, 0.05, 0.5]),
  ])
}

/** The seated leg press: the plate runs on a rail in front, the stack stands behind the seat. */
function legPress({ single = false, calf = false } = {}) {
  const f = new Figure([0, 0.49, -0.27], -24).head(16)
  f.arms([0.245, 0.45, -0.2], [0.6, 0, -1])
  const lean = [0.05, 1, 0.2]
  const far = calf ? [0.11, 0.56, mv(0.41, 0.465)] : mv([0.12, 0.6, 0.27], [0.12, 0.61, 0.19], [0.12, 0.655, 0.465])
  const toes = calf ? mv([0.03, 0.62, 0.8], [0.03, 1, -0.32]) : lean
  f.legs(single ? [[0.13, 0.06, 0.2], [-0.1, far[1], far[2]]] : far, single ? [[0.3, 1, 0.4], [-0.2, 1, 0]] : [0.35, 1, 0], { toes: single ? [[0.1, -0.12, 1], lean] : toes })
  const { up, ahead, tilt } = sole(lean)
  let plate = add([0, far[1] + 0.03, far[2]], mul(up, -0.074))
  if (calf) {
    // only the balls of the feet are on the plate, at its lower edge
    const s = sole(toes)
    plate = add(add([0, far[1], far[2]], mul(s.ahead, 0.135)), add(mul(s.up, -0.058), add(mul(ahead, 0.13), mul(up, -0.016))))
  }
  const rail = 0.3
  const lift = moving(0.08, (k) => (calf ? 0.12 * (1 - k) + 0.02 : 0.02 + 0.28 * k))
  return scene(
    f,
    [
      seat(f.hip, { tilt: -24, high: 0.33, post: false }),
      block(plate, [0.25, 0.016, 0.2], { tilt, color: DARK }),
      block(add(plate, mul(up, -0.02)), [0.262, 0.008, 0.212], { tilt, color: FRAME }),
      SIDES.map((s) => beam(add(plate, [s * 0.12, -0.1, 0.03]), [s * 0.12, rail + 0.03, plate[2] + 0.13])),
      block([0, rail + 0.03, plate[2] + 0.13], [0.16, 0.03, 0.075], { color: DARK }),
      // rail, seat post and base
      SIDES.map((s) => rod([s * 0.09, rail, 0.12], [s * 0.09, rail, 0.98], 0.015)),
      beam([0, 0.27, -0.5], [0, 0.27, 1.0], { w: 0.04, h: 0.03 }),
      beam([0, 0.05, -0.2], [0, 0.3, -0.2], { w: 0.04 }),
      beam([0, 0.28, -0.42], f.at(0.45, -0.19), { w: 0.03 }),
      SIDES.map((s) => [
        ground([s * 0.3, -0.62], [s * 0.3, 1.02]),
        // the curved handles beside the seat
        rod([s * 0.245, 0.45, -0.27], [s * 0.245, 0.45, -0.12], 0.0145, RUBBER, { grip: true }),
        pipe([[s * 0.245, 0.45, -0.12], [s * 0.245, 0.4, -0.07], [s * 0.2, 0.3, -0.07], [0, 0.28, -0.07]], 0.0145),
        // the frame around the plate
        pipe([[s * 0.3, 0.05, 0.98], [s * 0.3, 0.72, 0.9], [s * 0.27, 0.8, 0.84], [s * 0.2, 0.82, 0.8]], 0.021),
        beam([s * 0.3, 0.05, 0.98], [0, 0.27, 0.98], { w: 0.02 }),
      ]),
      pipe([[-0.2, 0.82, 0.8], [0.2, 0.82, 0.8]], 0.021),
      beam([-0.3, 0.05, 1.0], [0.3, 0.05, 1.0]),
      beam([-0.3, 0.05, -0.6], [0.3, 0.05, -0.6]),
      stack([0, -0.75], Z, { lift, high: 1.5, carriage: false, loose: false }),
    ],
    { az: -56, el: 18 },
  )
}

/** `step`: which foot moves. Forward lunges bring the front foot back, the others bring the rear one forward. */
function lunge(load, { rear = 'floor', tilt: lean = 6, tall = 0, step } = {}) {
  const end = { front: [0, 0.87, -0.42], rear: [0, 0.87, 0.35] }[step] ?? (rear === 'box' ? [0, 1.195, 0.25] : [0, 0.755, -0.01])
  const hip = mv([0, 0.52 + tall, 0], end)
  const tilt = mv(lean, step || rear === 'box' ? 1 : lean * 0.5)
  const f = new Figure(hip, tilt)
  const props = []
  if (load === 'barbell') {
    const c = onBack(f)
    f.arms(add(c, [0.31, 0, 0]), [0.25, -1, -0.7])
    props.push(barbell(c))
  } else if (load === 'dumbbells') {
    f.arms([0.29, hip[1] - 0.12, hip[2] + 0.03 + tilt * 0.006], [0.2, 0, -1])
    props.push(dumbbells(f.hands, Z))
  } else if (load === 'hips') f.arms(add(hip, [0.165, 0.1, 0.03]), [1, 0, -0.6], { flat: [{ palm: [-1, 0, 0], fingers: [0, -0.4, 1] }, { palm: [1, 0, 0], fingers: [0, -0.4, 1] }] })
  else f.arms(f.at(0.33, 0.24, 0.04), [0.8, -1, 0])
  // The near leg is in front.
  const near = step === 'front' ? add(mv([-0.1, 0.06, 0.36], [-0.1, 0.06, -0.42]), [0, 0.1 * hop(), 0]) : [-0.1, 0.06, 0.36]
  if (rear === 'bench') {
    f.legs([[0.1, 0.47, -0.5], near], [[0, -1, 0.25], [0, 0, 1]], { toes: [[0, -0.45, -1], [-0.05, -0.12, 1]] })
    props.push(cushion([0, 0.37, -0.6], [0.4, 0.032, 0.14]), beam([-0.34, 0.325, -0.6], [0.34, 0.325, -0.6], { w: 0.03 }), SIDES.map((s) => [beam([s * 0.3, 0.33, -0.6], [s * 0.3, 0.05, -0.6]), ground([s * 0.3, -0.78], [s * 0.3, -0.42])]))
  } else if (rear === 'box') {
    f.legs([add(mv([0.1, 0.09, -0.3], [0.1, 0.39, 0.27]), [0, 0.2 * hop(), -0.08 * hop()]), [-0.1, 0.39, 0.27]], [[0, 0, 1], [0, 0, 1]], { toes: [mv([0, -0.6, 1], [0, -0.12, 1]), [0, -0.12, 1]], tiptoe: [true, false] })
    props.push(plinth([0, 0.165, 0.33], [0.26, 0.165, 0.2]))
  } else {
    const back = [0.1, 0.15 + tall, -0.43]
    const to = { front: [0.1, 0.06, -0.42], rear: [0.1, 0.06, 0.36] }[step] ?? back
    f.legs([add(mv(back, to), [0, step === 'rear' ? 0.08 * hop() : 0, 0]), near], [mv([0, -1, 0.6], step ? [0, -0.1, 1] : [0, -1, 0.6]), [0, 0, 1]], { toes: [mv([0, -1, 0.5], step ? [0.05, -0.12, 1] : [0, -1, 0.5]), [-0.05, -0.12, 1]], tiptoe: [true, false] })
  }
  return scene(f, props, { az: -58 })
}

// ---- Hinges ------------------------------------------------------------------------------------

function hinge(load, { tilt = 66, stiff = false } = {}) {
  const f = new Figure(mv([0, stiff ? 0.845 : 0.8, stiff ? -0.18 : -0.25], [0, 0.873, -0.01]), mv(tilt, 1)).head(mv(-22, 0))
  const s = f.at(0.4)
  const hands = [0.24, s[1] - 0.53, s[2] + mv(-0.03, 0.14)]
  const props = []
  let view = { az: -64 }
  if (load === 'barbell') {
    f.arms(hands, [0, 0, -1])
    props.push(barbell(mid(f.hands)))
  } else if (load === 'dumbbells') {
    f.arms([0.2, hands[1], hands[2]], [0, 0, -1])
    props.push(dumbbells(f.hands))
  } else if (load === 'back') {
    const c = onBack(f)
    f.arms(add(c, [0.31, 0, 0]), [0.25, -1, -0.7])
    props.push(barbell(c))
  } else if (load === 'cable') {
    f.arms(mv([0.035, 0.5, -0.1], [0.035, 0.74, 0.17]), [0.2, 0, 1])
    const c = mid(f.hands)
    const knot = add(c, mul(norm(add([0, 0.24, -1], mul(c, -1))), 0.15))
    props.push(rope(knot, f.hands), cable([0, 0.22, -1.0], knot, { rest: 0.8 }))
    view = { az: -72 }
  } else if (load === 'band') {
    const c = f.at(0.47, 0.0, 0.16)
    f.arms(c, [0.6, -1, 0.4])
    props.push(both([c, [-c[0], c[1], c[2]]], (h, k) => band([k * 0.11, 0.01, 0.03], h)), band(c, f.at(0.5, -0.07, 0.07), f.at(0.5, -0.07, -0.07), [-c[0], c[1], c[2]]))
  }
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, props, view)
}

function deadlift(kind) {
  const p = {
    floor: { hip: [0, 0.505, -0.3], tilt: 54, hands: [0.25, 0.212, 0.05], foot: [0.12, 0.06, 0] },
    sumo: { hip: [0, 0.47, -0.2], tilt: 50, hands: [0.1, 0.212, 0.09], foot: [0.37, 0.06, 0] },
    rack: { hip: [0, 0.73, -0.23], tilt: 46, hands: [0.25, 0.49, 0.05], foot: [0.12, 0.06, 0] },
    trap: { hip: [0, 0.55, -0.2], tilt: 42, hands: [0.31, 0.3, 0.04], foot: [0.12, 0.06, 0] },
  }[kind]
  const top = { sumo: [0.1, 0.68, 0.14], trap: [0.31, 0.72, 0.03] }[kind] ?? [0.25, 0.72, 0.14]
  const f = new Figure(mv(p.hip, [0, kind === 'sumo' ? 0.808 : 0.868, -0.01]), mv(p.tilt, 0)).head(mv(-26, 0)).arms(mv(p.hands, top), [0, 0, -1])
  f.legs(p.foot, kind === 'sumo' ? [1, 0, 0.7] : [0.2, 0, 1], { toes: kind === 'sumo' ? [0.8, -0.1, 0.6] : [0.15, -0.12, 1] })
  const c = mid(f.hands)
  const props = []
  if (kind === 'trap') {
    // the handles stand above the ring the plates hang on
    const y = c[1] - 0.09
    const ring = [[0.31, y, -0.16], [0.31, y, 0.24], [0.14, y, 0.42], [-0.14, y, 0.42], [-0.31, y, 0.24], [-0.31, y, -0.16], [-0.14, y, -0.34], [0.14, y, -0.34]]
    props.push(ring.map((q, i) => tube(q, ring[(i + 1) % 8], 0.0165)))
    props.push(SIDES.map((s) => [
      rod([s * 0.31, c[1], c[2] - 0.07], [s * 0.31, c[1], c[2] + 0.07], 0.0145, STEEL, { grip: true }),
      SIDES.map((k) => tube([s * 0.31, c[1], c[2] + k * 0.07], [s * 0.31, y, c[2] + k * 0.09], 0.0125)),
      loaded([s * 0.39, y, c[2]], [s, 0, 0], 0.21, 2),
      rod([s * 0.31, y, c[2]], [s * 0.42, y, c[2]], 0.02),
    ]))
  } else props.push(barbell(c, { r: 0.21 }))
  if (kind === 'rack') props.push(SIDES.map((s) => [beam([s * 0.43, 0.05, 0.4], [s * 0.43, 1.75, 0.4], { w: 0.028, loose: true }), beam([s * 0.43, 0.05, -0.4], [s * 0.43, 1.75, -0.4], { w: 0.028, loose: true }), ground([s * 0.43, -0.46], [s * 0.43, 0.46]), beam([s * 0.43, 1.75, -0.42], [s * 0.43, 1.75, 0.42], { loose: true }), beam([s * 0.43, 0.451, 0.44], [s * 0.43, 0.451, -0.44], { w: 0.014, h: 0.025, color: DARK })]), beam([-0.43, 1.75, -0.4], [0.43, 1.75, -0.4], { loose: true }))
  return scene(f, props, { az: { sumo: -28, rack: -16 }[kind] ?? -52 })
}

function singleLegHinge() {
  const f = new Figure(mv([0, 0.862, -0.04], [0, 0.873, 0]), mv(72, 0)).head(mv(-20, 0)).arms(mv([0.18, 0.44, 0.33], [0.22, 0.72, 0.04]), [0, 0, -1])
  f.legs([swing([0.06, 0.92, -0.8], [0.08, 0.1, -0.12], [0, 0, 1]), [-0.04, 0.06, 0.02]], [[0, -1, 0.2], [0, 0, 1]], { toes: [mv([0, -1, -0.2], [0, -0.5, 1]), [0, -0.12, 1]] })
  return scene(f, [], { az: -66 })
}

function swingBell() {
  const f = new Figure(mv([0, 0.87, -0.01], [0, 0.72, -0.27]), mv(0, 54)).head(mv(0, -26)).arms(swing([0.035, 1.2, 0.55], [0.035, 0.56, -0.16], [0.5, 0, -1]), [0.5, -1, 0])
  f.legs([0.18, 0.06, 0], [0.2, 0, 1], { toes: [0.3, -0.12, 1] })
  // it hangs on in the direction of the arms
  return scene(f, [kettlebell(mid(f.hands), norm(mv([0, 0, 1], [0, -0.75, -0.7])))], { az: -58, crop: 0.3 })
}

function hyperextension() {
  const f = new Figure([0, 0.74, 0], mv(62, 56, 122)).head(mv(-10, -4, 6))
  f.arms(f.at(0.35, 0.18, -0.07), [1, -0.2, 0])
  f.legs([0.09, 0.2, -0.56], [0, 0.6, 1], { toes: [0.05, -0.75, 1] })
  return scene(f, [
    SIDES.map((s) => cushion([s * 0.1, 0.565, 0.045], [0.085, 0.14, 0.034], { tilt: 46, board: 1 })),
    beam([-0.12, 0.53, 0.085], [0.12, 0.53, 0.085]),
    beam([0, 0.53, 0.09], [0, 0.05, 0.3], { w: 0.03 }),
    beam([0, 0.35, 0.17], [0, 0.1, -0.66], { w: 0.03 }),
    ground([0, 0.34], [0, -0.7]),
    ground([-0.26, 0.34], [0.26, 0.34]),
    ground([-0.22, -0.7], [0.22, -0.7]),
    roll([-0.2, 0.33, -0.6], [0.2, 0.33, -0.6]),
    beam([0, 0.12, -0.66], [0, 0.33, -0.62], { w: 0.02 }),
    footplate([0, 0.2, -0.56], [0, -0.75, 1], [0.2, 0.01, 0.09]),
  ], { az: -66 })
}

function thrust(load) {
  const shoulders = [0, 0.47 + 0.4 * Math.cos(rad(-87)), 0.4 * Math.sin(rad(-87))]
  const tilt = mv(-87, -48)
  const f = new Figure(hipFor(shoulders, 0.4, tilt), tilt).head(mv(30, 14))
  const top = add(f.hip, mv([0, 0.13, 0.02], [0, 0.1, 0.11]))
  const props = []
  if (load === 'barbell') {
    const c = add(top, [0, 0.035, 0])
    f.arms(add(c, [0.27, 0, 0]), [1, 0.2, -0.3])
    props.push(barbell(c), rod(add(c, [-0.17, 0, 0]), add(c, [0.17, 0, 0]), 0.042, CUSHION, { finish: 'pad' }))
  } else if (load === 'dumbbell') {
    const c = add(top, [0, 0.06, 0])
    f.arms(add(c, [0.17, 0.01, 0]), [1, 0.2, -0.3], { flat: [{ palm: [-1, 0, 0], fingers: [0, 0.3, 1] }, { palm: [1, 0, 0], fingers: [0, 0.3, 1] }] })
    props.push(dumbbell(c, X, { size: 1.25 }))
  } else {
    const c = add(top, [0, 0.045, 0])
    f.arms(add(f.hip, [0.27, 0.0, -0.06]), [1, 0.2, -0.3], { thumb: Y })
    props.push(roll(add(c, [-0.25, 0, 0]), add(c, [0.25, 0, 0]), 0.056))
    props.push(SIDES.map((s) => [
      beam(add(c, [s * 0.29, 0, 0]), [s * 0.32, 0.2, -0.75], { w: 0.022 }),
      loaded(lerp(add(c, [s * 0.29, 0, 0]), [s * 0.32, 0.2, -0.75], 0.3).map((v, i) => (i ? v : v + s * 0.03)), [s, 0, 0], 0.17, 1),
      beam([s * 0.32, 0.05, -0.75], [s * 0.32, 0.24, -0.75]),
      ground([s * 0.32, -0.85], [s * 0.32, 0.6]),
      rod(add(f.hands[s > 0 ? 0 : 1], [0, -0.07, 0]), add(f.hands[s > 0 ? 0 : 1], [0, 0.07, 0]), 0.0145, RUBBER, { grip: true }),
      tube(add(f.hands[s > 0 ? 0 : 1], [0, -0.07, 0]), [s * 0.29, 0.34, -0.42], 0.0125, FRAME),
    ]), beam([-0.32, 0.05, -0.8], [0.32, 0.05, -0.8]))
  }
  f.legs([0.14, 0.06, 0.41], [0.15, 1, 0], { toes: [0.1, -0.1, 1] })
  return scene(f, [props, cushion([0, 0.342, -0.42], [0.38, 0.032, 0.13]), beam([-0.32, 0.295, -0.42], [0.32, 0.295, -0.42], { w: 0.03 }), SIDES.map((s) => [beam([s * 0.27, 0.3, -0.42], [s * 0.27, 0.05, -0.42]), ground([s * 0.27, -0.6], [s * 0.27, -0.24])])], { az: -56 })
}

function bridge({ load, single } = {}) {
  const shoulders = [0, 0.36 + 0.4 * Math.cos(rad(-124)), 0.4 * Math.sin(rad(-124))]
  const tilt = mv(-124, -91)
  const f = new Figure(hipFor(shoulders, 0.4, tilt), tilt).head(mv(34, 6))
  const props = [mat(-0.1)]
  if (load) {
    const c = add(f.hip, [0, 0.16, 0.05])
    f.arms(add(c, [0.27, 0, 0]), [1, 0, -0.3])
    props.push(barbell(c), rod(add(c, [-0.17, 0, 0]), add(c, [0.17, 0, 0]), 0.042, CUSHION, { finish: 'pad' }))
  } else f.arms([0.33, 0.014, 0.12], [1, -0.4, 0], { flat: DOWN })
  f.legs(single ? [mv([0.1, 0.72, 0.68], [0.1, 0.5, 0.76]), [-0.13, 0.06, 0.4]] : [0.13, 0.06, 0.4], [0.1, 1, 0], { toes: single ? [[0, 0.9, 0.5], [-0.1, -0.1, 1]] : [0.1, -0.1, 1] })
  return scene(f, props, { az: -60 })
}

// ---- Presses -------------------------------------------------------------------------------------

/** `hands` and `to` count from the shoulders: where the picture has them and the other end. */
function lying({ kind = 'flat', hands, to, pole = [1, -0.35, 0], poleTo, look = -13, bar = false, hold }) {
  const p = {
    flat: { hip: [0, 0.5, 0.24], tilt: -90, foot: [0.24, 0.06, 0.52], knee: [0.3, 1, 0.7] },
    incline: { hip: [0, 0.47, 0.14], tilt: -47, foot: [0.2, 0.06, 0.52], knee: [0.2, 1, 0.6] },
    decline: { hip: [0, 0.62, 0.24], tilt: -108, foot: [0.1, 0.4, 0.68], knee: [0, 1, 0.3] },
    floor: { hip: [0, 0.115, 0.24], tilt: -90, foot: [0.14, 0.06, 0.64], knee: [0.15, 1, 0] },
  }[kind]
  const f = new Figure(p.hip, p.tilt).head(look)
  const s = f.at(0.4)
  const from = (h) => [h[0], s[1] + h[1], s[2] + h[2]]
  f.arms(swing(from(hands), from(to), poleTo), pole, hold)
  f.legs(p.foot, p.knee, { toes: kind === 'decline' ? [0, 0.6, 1] : [0.15, -0.12, 1] })
  const props = []
  if (kind === 'flat') props.push(bench([0, 0.374, -0.05], 1.16), bar ? posts(-0.36, 0.95) : [])
  if (kind === 'incline') props.push(seat(f.hip, { tilt: -47, high: 0.38 }), bar ? posts(-0.42, 1.12) : [])
  if (kind === 'decline') props.push(bench([0, 0.42, -0.04], 1.12, { tilt: -18 }), bar ? posts(-0.42, 0.86) : [], roll([-0.19, 0.5, 0.66], [0.19, 0.5, 0.66]), beam([0, 0.5, 0.66], [0, 0.3, 0.42], { w: 0.022 }))
  if (kind === 'floor') props.push(mat(0))
  return { f, props }
}

function press(kind, load, { grip, view } = {}) {
  const bar = load === 'barbell' || load === 'smith'
  const g = grip ?? (bar ? 0.28 : 0.2)
  const low = { flat: [0.15, 0.1], incline: [0.1, 0.15], decline: [0.17, 0.05], floor: [0.2, 0.13] }[kind]
  const { f, props } = lying({
    kind,
    bar: load === 'barbell',
    hands: [g, 0.525, kind === 'incline' ? 0.1 : 0.03],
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

function pushup(kind = 'floor') {
  const p = {
    floor: { hip: [0, 0.31, 0], tilt: 82, hands: [0.25, 0.014, 0.42], foot: [0.08, 0.11, -0.75] },
    feet: { hip: [0, 0.43, 0], tilt: 98, hands: [0.25, 0.014, 0.44], foot: [0.08, 0.52, -0.77] },
    hands: { hip: [0, 0.46, 0], tilt: 62, hands: [0.23, 0.42, 0.45], foot: [0.08, 0.11, -0.67] },
    pike: { hip: [0, 0.77, 0], tilt: 143, hands: [0.22, 0.014, 0.42], foot: [0.1, 0.11, -0.36] },
  }[kind]
  const range = { floor: [0.18, 0.515], feet: [0.19, 0.515], hands: [0.58, 0.905] }[kind]
  if (K != null) Object.assign(p, range ? plankAt(p.foot, mix(range[0], range[1], K)) : { hip: mix([0, 0.75, 0.02], [0, 0.78, 0], K), tilt: mix(160, 131, K) })
  const f = new Figure(p.hip, p.tilt).head(kind === 'pike' ? 0 : -24).arms(p.hands, [0.8, 0.5, -1], { flat: DOWN })
  f.legs(p.foot, [0, -1, 1], { toes: kind === 'feet' ? [0, -0.8, -0.6] : [0, -1, 0.5], tiptoe: kind !== 'feet' })
  const props = []
  if (kind === 'feet') props.push(plinth([0, 0.225, -0.82], [0.3, 0.225, 0.16]))
  else if (kind === 'hands') props.push(plinth([0, 0.21, 0.5], [0.36, 0.21, 0.15]))
  if (kind === 'floor' || kind === 'pike') props.push(mat(-0.1))
  return scene(f, props, { az: -60, el: kind === 'pike' ? 14 : 9 })
}

function handstand() {
  const f = new Figure(mv([0, 0.94, 0], [0, 0.76, 0]), 180).head(-20).arms([0.25, 0.014, -0.05], [1, 0, 0.8], { flat: { palm: [0, -1, 0], fingers: [0.1, 0, -1] } })
  f.legs(mv([0.06, 1.73, 0.02], [0.06, 1.55, 0.02]), [0, 0, -1], { toes: [0, 1, -0.1] })
  return scene(f, [mat(0, 0.6)], { az: 150 })
}

function dips({ lean = 6, machine = false } = {}) {
  if (machine) {
    const f = new Figure([0, 0.5, -0.05], 4).arms(swing3([0.29, 0.52, 0.12], [0.29, 0.72, 0.14], [0.29, 0.41, 0.08]), [0.3, 0, -1])
    f.legs([0.13, 0.06, 0.34], [0.1, 1, 0.5])
    return scene(f, [
      seat(f.hip, {}),
      both(f.hands, (h, s) => [rod(add(h, [0, 0, -0.08]), add(h, [0, 0, 0.09]), 0.0155, RUBBER, { grip: true }), beam(add(h, [s * 0.03, 0, -0.08]), [s * 0.32, 0.62, -0.42], { w: 0.02 }), beam([s * 0.32, 0.05, -0.42], [s * 0.32, 0.66, -0.42]), tube(add(h, [0, 0, -0.08]), add(h, [s * 0.03, 0, -0.08]), 0.0155, FRAME)]),
      beam([-0.32, 0.05, -0.42], [0.32, 0.05, -0.42]),
      beam([-0.32, 0.64, -0.42], [0.32, 0.64, -0.42]),
      stack([0, -0.62], Z, { lift: moving(0.12, (k) => 0.02 + 0.26 * k), high: 1.5, carriage: false }),
    ], { az: -50 })
  }
  const up = mv(0, -0.07, 0.19)
  const f = new Figure([0, 0.76 + lean * 0.0012 + up, -lean * 0.004], lean).head(lean * 0.5)
  f.arms([0.27, 0.82, 0.03], [0.35, 0.2, -1])
  f.legs([0.07, 0.34 + up, -0.36], [0, -0.3, 1], { toes: [0, -1, -0.5] })
  return scene(f, [
    SIDES.map((s) => [
      rod([s * 0.27, 0.82, -0.1], [s * 0.27, 0.82, 0.2], 0.0165, RUBBER, { grip: true }),
      pipe([[s * 0.27, 0.82, 0.2], [s * 0.27, 0.8, 0.26], [s * 0.27, 0.72, 0.3], [s * 0.27, 0.05, 0.3]], 0.019),
      pipe([[s * 0.27, 0.82, -0.1], [s * 0.27, 0.82, -0.42]], 0.019),
      beam([s * 0.27, 0.05, -0.44], [s * 0.27, 1.0, -0.44], { w: 0.028 }),
      ground([s * 0.27, -0.58], [s * 0.27, 0.42]),
    ]),
    beam([-0.27, 0.98, -0.44], [0.27, 0.98, -0.44]),
    beam([-0.27, 0.28, -0.44], [0.27, 0.28, -0.44]),
  ], { az: -48 })
}

function benchDips() {
  const f = new Figure(mv([0, 0.33, 0.08], [0, 0.26, 0.08], [0, 0.5, 0.04]), 3).arms([0.22, 0.405, -0.19], [0.2, 0.2, -1], { flat: { palm: [0, -1, 0], fingers: [0.1, -0.35, 1] } })
  f.legs([0.09, 0.08, mv(0.84, 0.64, 0.64)], [0, 1, 0], { toes: [0, 1, 0.4] })
  return scene(f, [cushion([0, 0.37, -0.27], [0.44, 0.032, 0.14]), beam([-0.38, 0.325, -0.27], [0.38, 0.325, -0.27], { w: 0.03 }), SIDES.map((s) => [beam([s * 0.33, 0.33, -0.27], [s * 0.33, 0.05, -0.27]), ground([s * 0.33, -0.45], [s * 0.33, -0.09])])], { az: -58 })
}

/** Seated machine press: straight ahead or upwards, handles on lever arms. */
function machinePress({ up = 0, tilt = -8, plates = false, triceps = false } = {}) {
  const f = new Figure([0, 0.5, -0.1], tilt)
  const s = f.at(0.4)
  const to = triceps ? [0.13, s[1] - 0.33, s[2] + 0.36] : [0.25, s[1] - 0.06 + up * 0.46, s[2] + 0.46 - up * 0.36]
  const back = triceps ? [0.13, s[1] - 0.07, s[2] + 0.27] : [0.31, s[1] - 0.1 + up * 0.16, s[2] + 0.16]
  f.arms(swing(to, back, triceps ? undefined : [1, -0.6, -0.5]), triceps ? [0.2, -1, -0.6] : [1, -0.5, 0])
  f.legs([0.17, 0.06, 0.32], [0.15, 1, 0.5])
  const lever = both(f.hands, (h, k) => {
    const out = add(h, [k * 0.1, 0, 0])
    const pivot = triceps ? [k * 0.3, 0.62, -0.44] : [k * 0.36, 1.42, -0.42]
    const elbow = triceps ? lerp(out, pivot, 0.5) : [k * 0.37, Math.max(out[1], 1.0) + 0.1, Math.min(out[2], 0.1) - 0.02]
    const peg = lerp(elbow, pivot, 0.45)
    return [rod(add(h, [-k * 0.05, 0, 0]), add(h, [k * 0.06, 0, 0]), 0.0155, RUBBER, { grip: true }), pipe([add(h, [k * 0.06, 0, 0]), out, elbow], 0.0165), beam(elbow, pivot, { w: 0.021 }), rod(add(pivot, [-k * 0.04, 0, 0]), add(pivot, [k * 0.03, 0, 0]), 0.035, DARK), plates ? loaded(add(peg, [k * 0.02, 0, 0]), [k, 0, 0], 0.17, 2) : []]
  })
  const high = triceps ? 0.64 : 1.44
  return scene(f, [
    seat(f.hip, { tilt }),
    lever,
    SIDES.map((k) => [beam([k * 0.3, 0.05, -0.44], [k * 0.3, high, -0.44], { w: 0.028 }), ground([k * 0.3, -0.62], [k * 0.3, 0.1])]),
    beam([-0.3, high - 0.02, -0.44], [0.3, high - 0.02, -0.44]),
    beam([-0.3, 0.05, -0.44], [0.3, 0.05, -0.44]),
    plates ? [] : stack([0, -0.58], Z, { lift: moving(0.2, (k) => 0.26 * (1 - k) + 0.02), high: 1.6, carriage: false }),
  ], { az: -46 })
}

function standingPush(kind) {
  const f = new Figure([0, 0.84, 0], 10)
  const props = []
  f.arms(swing([0.17, 1.17, 0.52], [0.33, 1.13, 0.2], [1, -0.5, -0.6]), [1, -0.4, 0])
  f.legs([[0.1, 0.09, -0.3], [-0.1, 0.06, 0.2]], [[0, 0, 1], [0, 0, 1]], { toes: [[0, -0.45, 1], [0, -0.12, 1]], tiptoe: [true, false] })
  if (kind === 'cable') props.push(both(f.hands, (h, s) => { const from = [s * 0.55, 1.2, -0.75]; return [stirrup(h, [1, 0.2 * s, 0], from), cable(from, ring(h, from), { face: Z, rest: 0.8 })] }))
  else props.push(both(f.hands, (h, s) => pulled(h, [1, 0.2 * s, 0], [s * 0.245, 1.15, 0.05], [s * 0.15, 1.17, -0.125], [0, 1.17, -0.13])))
  return scene(f, props, { az: -50, ...CLOSE })
}

function overhead(load, { seated = false, dip = 0 } = {}) {
  const hip = seated ? [0, 0.5, -0.05] : [0, 0.876 - mv(dip, 0, dip), dip ? mv(-0.03, 0, -0.03) : 0]
  const f = new Figure(hip, seated ? -5 : 0)
  const s = f.at(0.4)
  const props = []
  if (load === 'arnold') {
    f.arms(swing([0.13, s[1] - 0.02, s[2] + 0.27], [0.21, s[1] + 0.55, s[2] + 0.03], [1, -0.2, 0.1]), [0.25, -1, 0.3], { thumb: moving(X, (t) => [Math.cos(Math.PI * t), 0, -Math.sin(Math.PI * t)]) })
    // the palms turn from the face to the front on the way up
    props.push(both(f.hands, (h, k) => dumbbell(h, moving(X, (t) => [Math.cos(Math.PI * t), 0, -k * Math.sin(Math.PI * t)]))))
  } else {
    const wide = load === 'barbell' || load === 'smith' ? 0.28 : 0.23
    const low = load === 'barbell' ? [wide, s[1] + 0.05, s[2] + 0.17] : load === 'smith' ? [wide, s[1] + 0.05, s[2] + 0.17] : [0.32, s[1] + 0.1, s[2] + 0.05]
    f.arms(swing([wide, s[1] + 0.555, s[2] + 0.02], low, load === 'barbell' || load === 'smith' ? [0.7, -1, 0.3] : [1, -1, 0.1]), [1, -0.2, 0.1])
    if (load === 'barbell') props.push(barbell(mid(f.hands), { r: 0.17 }))
    if (load === 'smith') props.push(smith(mid(f.hands)))
    if (load === 'dumbbells') props.push(dumbbells(f.hands))
    if (load === 'band') props.push(both(f.hands, (h, k) => pulled(h, X, [k * 0.17, 0.01, 0.03])))
    if (load === 'machine') {
      props.push(both(f.hands, (h, k) => { const out = add(h, [k * 0.1, 0, 0]); const pivot = [k * 0.36, 0.95, -0.42]; return [rod(add(h, [-k * 0.05, 0, 0]), add(h, [k * 0.06, 0, 0]), 0.0155, RUBBER, { grip: true }), pipe([add(h, [k * 0.06, 0, 0]), out, [k * 0.38, out[1] - 0.05, -0.12]], 0.0165), beam([k * 0.38, out[1] - 0.05, -0.12], pivot, { w: 0.021 }), rod(add(pivot, [-k * 0.05, 0, 0]), add(pivot, [k * 0.03, 0, 0]), 0.035, DARK), beam([k * 0.3, 0.05, -0.42], [k * 0.3, 1.0, -0.42]), ground([k * 0.3, -0.6], [k * 0.3, 0.1])] }))
      props.push(beam([-0.3, 0.98, -0.42], [0.3, 0.98, -0.42]), beam([-0.3, 0.05, -0.42], [0.3, 0.05, -0.42]), stack([0, -0.56], Z, { lift: moving(0.2, (k) => 0.28 * (1 - k) + 0.02), high: 1.5, carriage: false }))
    }
  }
  if (seated) {
    f.legs([0.17, 0.06, 0.34], [0.15, 1, 0.5])
    props.push(seat(hip, { tilt: -5 }))
  } else f.legs([0.13, 0.06, 0], [0.1, 0, 1])
  return scene(f, props, { az: -38, el: 10, crop: seated ? null : 0.6 })
}

function landmine() {
  const f = new Figure([0, 0.84, -0.05], 12)
  const end = [-0.12, 1.45, 0.33]
  f.arms([[0.17, 0.96, 0.0], swing(end, [-0.19, 1.27, 0.11], [-0.4, -1, -0.2])], [[1, 0, -0.6], [-0.7, -1, 0]], { flat: [{ palm: [-1, 0, 0], fingers: [0, -0.4, 1] }, null], thumb: [undefined, 'up'] })
  f.legs([[0.1, 0.06, 0.12], [-0.1, 0.09, -0.32]], [[0, 0, 1], [0, 0, 1]], { toes: [[0.1, -0.12, 1], [0, -0.45, 1]], tiptoe: [false, true] })
  const base = [-0.12, 0.05, 1.25]
  const grip = moving(end, () => f.hands[1])
  const on = (t) => lerp(grip, base, t)
  return scene(f, [
    rod(on(-0.05), on(0.17), 0.022, STEEL, { grip: true }),
    rod(on(0.17), on(0.18), 0.034),
    rod(on(0.17), base, 0.0135),
    { kind: 'plate', a: on(0.1), b: on(0.125), ra: 0.17, color: RUBBER, finish: 'rubber' },
    { kind: 'plate', a: on(0.127), b: on(0.152), ra: 0.17, color: RUBBER, finish: 'rubber' },
    rod(add(base, [0, 0, -0.06]), add(base, [0, 0, 0.03]), 0.03, DARK),
    block([-0.12, 0.015, 1.25], [0.14, 0.015, 0.14], { color: DARK }),
  ], { az: -64 })
}

// ---- Rows ------------------------------------------------------------------------------------------

function row(load, { tilt = 58, grip = 0.27, low = false, under = false } = {}) {
  const f = new Figure([0, 0.77, -0.24], tilt).head(-24)
  const s = f.at(0.4)
  const props = []
  const hold = under ? { thumb: 'out' } : {}
  if (low) f.arms(swing([grip, 0.205, s[2] - 0.02], [grip, s[1] - 0.24, s[2] - 0.08], [0.6, 0.7, -1]), [0.2, 0, -1])
  else f.arms(swing([grip, s[1] - 0.3, s[2] - 0.12], [grip, s[1] - 0.53, s[2] + (load === 'smith' ? -0.08 : 0.03)], [0.2, 0, -1]), [grip > 0.2 ? 0.6 : 0.1, 0.7, -1], hold)
  if (load === 'barbell') props.push(barbell(mid(f.hands)))
  if (load === 'smith') props.push(smith(mid(f.hands)))
  if (load === 'dumbbells') props.push(dumbbells(f.hands, Z))
  if (load === 'tbar') {
    const c = mid(f.hands)
    const base = [0, 0.05, -0.85]
    const on = (t) => lerp(c, base, t)
    props.push(
      rod(on(-0.32), on(0.02), 0.022),
      rod(on(0.02), base, 0.0135),
      both(f.hands, (h) => [rod(add(h, [0, 0, -0.06]), add(h, [0, 0, 0.06]), 0.0145, RUBBER, { grip: true }), tube(add(h, [0, 0, 0.06]), on(-0.03), 0.0125, DARK)]),
      [-0.12, -0.17, -0.22].map((t) => ({ kind: 'plate', a: on(t), b: on(t - 0.045), ra: 0.165, color: RUBBER, finish: 'rubber' })),
      block([0, 0.015, -0.85], [0.14, 0.015, 0.14], { color: DARK }),
      rod(add(base, [0, 0, -0.03]), add(base, [0, 0, 0.06]), 0.03, DARK),
    )
  }
  f.legs([load === 'tbar' ? 0.17 : 0.12, 0.06, -0.02], [0.1, 0, 1])
  return scene(f, props, { az: -58, el: 22 })
}

function oneArmRow() {
  const f = new Figure([0, 0.77, -0.14], 74).head(-16)
  f.arms([[0.17, 0.4, 0.33], swing([-0.23, 0.62, 0.08], [-0.2, 0.36, 0.24], [-0.2, 0, -1])], [[0.5, 0, -1], [-0.2, 1, -0.8]], { flat: [DOWN, null] })
  f.legs([[0.12, 0.47, -0.5], [-0.2, 0.06, -0.12]], [[0, -1, 0.7], [0, 0, 1]], { toes: [[0, -0.3, -1], [0, -0.12, 1]] })
  return scene(f, [bench([0, 0.367, -0.06], 1.16).flat(9).map((s) => shift(s, 0.13)), dumbbell(f.hands[1], Z)], { az: -58, el: 18 })
}
/** Moves a shape sideways. */
const shift = (s, x) => ({ ...s, ...(s.c && { c: add(s.c, [x, 0, 0]) }), ...(s.a && { a: add(s.a, [x, 0, 0]), b: add(s.b, [x, 0, 0]) }) })

function inclineRow(load) {
  const f = new Figure([0, 0.64, -0.16], 47).head(-14)
  const s = f.at(0.4)
  f.arms(swing([0.25, s[1] - 0.29, s[2] - 0.12], [0.24, s[1] - 0.52, s[2] + 0.02], [0.2, 0, -1]), [0.5, 0.5, -1])
  f.legs([0.15, 0.09, -0.46], [0, -0.1, 1], { toes: [0, -0.7, 1], tiptoe: true })
  const props = [chestPad(f, 0.24, 0.3, 47, [0, 0.05, 0.3]), ground([0, 0.36], [0, -0.42]), ground([-0.22, 0.36], [0.22, 0.36]), ground([-0.2, -0.42], [0.2, -0.42])]
  if (load === 'dumbbells') props.push(dumbbells(f.hands, Z))
  else props.push(barbell(mid(f.hands), { half: 0.62, inner: 0.42, r: 0.15 }))
  return scene(f, props, { az: -60, el: 20 })
}
/** A cushion in front of the chest with the post that carries it. */
const chestPad = (f, up, high, tilt, foot, wide = 0.13) => [cushion(f.at(up, 0.168), [wide, high, 0.034], { tilt, board: 1 }), beam(f.at(up - 0.05, 0.215), foot, { w: 0.03 }), beam(f.at(up - high * 0.7, 0.212), f.at(up + high * 0.6, 0.212), { w: 0.028, h: 0.014 })]

function cableRow({ one = false } = {}) {
  const f = new Figure([0, 0.42, -0.24], mv(0, 12))
  if (one) f.arms([[0.13, 0.53, 0.12], swing([-0.17, 0.66, -0.05], [-0.13, 0.72, 0.34], [-0.2, -1, -0.3])], [[0.6, 0, -1], [-0.25, -0.1, -1]], { flat: [{ palm: [0, -1, 0], fingers: [0, 0.2, 1] }, null] })
  else f.arms(swing([0.05, 0.66, 0.0], [0.05, 0.72, 0.34], [0.5, -1, -0.3]), [0.5, -0.1, -1])
  const foot = [0.11, 0.22, 0.44]
  const toes = [0, 1, 0.35]
  f.legs(foot, [0.12, 1, 0], { toes })
  const grab = one ? f.hands[1] : mid(f.hands)
  const from = [0, 0.6, 1.0]
  return scene(f, [
    one ? [stirrup(grab, Y, from), cable(from, ring(grab, from), { rest: 0.55 })] : [both(f.hands, (h) => [rod(add(h, [0, -0.06, 0]), add(h, [0, 0.06, 0]), 0.0145, RUBBER, { grip: true }), SIDES.map((k) => tube(add(h, [0, k * 0.06, 0]), add(grab, [0, 0, 0.11]), 0.0075))]), cable(from, add(grab, [0, 0, 0.11]), { rest: 0.55 })],
    cushion([0, 0.288, -0.2], [0.155, 0.032, 0.34]),
    beam([0, 0.235, -0.5], [0, 0.235, 0.62], { w: 0.032 }),
    beam([0, 0.05, -0.42], [0, 0.23, -0.42]),
    ground([-0.24, -0.42], [0.24, -0.42]),
    ground([0, 0.5], [0, 1.0]),
    footplate(foot, toes, [0.24, 0.012, 0.13]),
    SIDES.map((s) => beam([s * 0.14, 0.21, 0.56], [0, 0.21, 0.62], { w: 0.02 })),
  ], { az: -118, el: 14 })
}

function machineRow({ high = false } = {}) {
  const f = new Figure([0, 0.5, -0.12], 6)
  const s = f.at(0.4)
  f.arms(high ? swing([0.27, s[1] + 0.06, s[2] + 0.27], [0.24, s[1] + 0.26, s[2] + 0.44], [0.6, -1, 0]) : swing([0.24, s[1] - 0.2, s[2] + 0.13], [0.22, s[1] - 0.12, s[2] + 0.5], [0.5, -1, -0.2]), high ? [0.7, -0.5, -0.4] : [0.35, -0.1, -1])
  f.legs([0.16, 0.06, 0.22], [0.15, 1, 0.5])
  return scene(f, [
    seat(f.hip, { back: false }),
    chestPad(f, 0.27, 0.17, 6, [0, 0.05, 0.42], 0.125),
    ground([0, 0.1], [0, 0.85]),
    SIDES.map((k) => [beam([k * 0.3, 0.05, 0.62], [k * 0.3, 1.62, 0.62], { w: 0.028 }), ground([k * 0.3, 0.3], [k * 0.3, 0.86])]),
    beam([-0.3, 1.6, 0.62], [0.3, 1.6, 0.62]),
    beam([-0.3, 0.05, 0.62], [0.3, 0.05, 0.62]),
    both(f.hands, (h, k) => {
      const pivot = high ? [k * 0.34, 1.56, 0.6] : [k * 0.34, 0.2, 0.6]
      const end = add(h, [k * 0.03, high ? 0.07 : -0.07, 0.02])
      const peg = lerp(end, pivot, 0.5)
      return [rod(add(h, [0, -0.06, 0]), add(h, [0, 0.06, 0]), 0.0145, RUBBER, { grip: true }), pipe([add(h, [0, high ? 0.06 : -0.06, 0]), end], 0.0145), beam(end, pivot, { w: 0.02 }), rod(add(pivot, [-k * 0.06, 0, 0]), add(pivot, [k * 0.03, 0, 0]), 0.035, DARK), loaded(add(peg, [k * 0.02, 0, 0]), [k, 0, 0], 0.16, 1)]
    }),
  ], { az: -122 })
}

function invertedRow() {
  // the hands stay at the straps, the body turns around the heels
  const s = [0, 0.42 + 0.4 * Math.cos(rad(-62)), 0.4 * Math.sin(rad(-62))]
  const low = plankAt([0, 0.08, -0.71], 0.36)
  const f = new Figure(mv([0, 0.42, 0], [0, low.hip[1], -low.hip[2]]), mv(-62, -low.tilt))
  f.arms([0.22, s[1] + 0.27, s[2] + 0.05], [0.6, -1, -0.5])
  f.legs([0.07, 0.08, 0.71], [0, 1, 0.4], { toes: [0, 1, 0.5] })
  const y = 1.42
  return scene(f, [both(f.hands, (h) => [stirrup(h, Z, [h[0], y, h[2]]), tube(ring(h, [h[0], y, h[2]]), [h[0], y, h[2]], 0.008, ACCENT, { finish: 'band' })]), gallows(y, s[2] + 0.05, { behind: -0.36 })], { az: -74, el: 6 })
}

function bandRow() {
  const f = new Figure([0, 0.115, -0.25], 0)
  f.arms(swing([0.16, 0.37, -0.03], [0.11, 0.42, 0.26], [0.5, -1, -0.3]), [0.5, -0.1, -1])
  f.legs([0.09, 0.1, 0.52], [0.1, 1, 0], { toes: [0, 1, 0.15] })
  return scene(f, [mat(0.1, 0.75), both(f.hands, (h, s) => pulled(h, Y, [s * 0.1, 0.17, 0.585], [0, 0.17, 0.59]))], { az: -112, el: 18 })
}

// ---- Pulling down and up -----------------------------------------------------------------------------

function pullup({ grip = 0.32, extra, under = false } = {}) {
  const top = 1.78
  const up = mv(0, 0.17, -0.15)
  const f = new Figure([0, 1.02 + up, -0.03], -6).head(-8)
  f.arms([grip, top, 0.06], under ? [0.1, -0.4, 1] : [1, -0.6, 0.2], under ? { thumb: 'out' } : {})
  const props = [gallows(top, 0.06, { behind: 0.5 })]
  if (extra === 'machine') {
    f.legs([0.09, 0.52 + up, -0.46], [0, -0.5, 1], { toes: [0, -0.3, -1] })
    props.push(cushion([0, 0.485 + up, -0.03], [0.21, 0.034, 0.17]), beam([0, 0.44 + up, -0.1], [0, 0.44 + up, 0.5], { w: 0.03 }), block([0, 0.44 + up, 0.53], [0.05, 0.07, 0.04], { color: DARK }), beam([0, 0.05, 0.56], [0, top, 0.56], { w: 0.035, loose: true }), stack([0, 0.72], [0, 0, -1], { lift: 0.24 - up, high: 1.7, carriage: false }))
  } else {
    f.legs([0.07, 0.4 + up, -0.3], [0, -0.2, 1], { toes: [0, -1, -0.5] })
    if (extra === 'plate') props.push(SIDES.map((s) => tube([s * 0.11, 0.97 + up, 0.09], [0, 0.6 + up, 0.17], 0.0065, STEEL)), { kind: 'plate', a: [0, 0.5 + up, 0.15], b: [0, 0.5 + up, 0.19], ra: 0.14, color: RUBBER, finish: 'rubber' })
    if (extra === 'band') props.push(band([-0.04, top, 0.06], [-0.1, 0.66 + up, 0.17], [0.1, 0.66 + up, 0.17], [0.04, top, 0.06]))
  }
  return scene(f, props, { az: under ? -128 : -146, el: 8, floor: 0 })
}

/** The boom of a lat tower: its cable comes down from `top`, the stack stands in front of the seat. */
const latTower = (top, to, rest) => [
  tube(top, to, 0.0048, DARK, { loose: true }),
  rod(add(top, [-0.012, 0.03, 0.03]), add(top, [0.012, 0.03, 0.03]), 0.043, RUBBER, { loose: true }),
  beam([0, 1.98, 0.74], [0, 1.94, top[2] - 0.02], { w: 0.03, loose: true }),
  stack([0, 0.78], [0, 0, -1], { lift: (top[1] - to[1] - rest) * 0.9, high: 1.98, carriage: false }),
  beam([0, 0.05, 0.66], [0, 1.96, 0.66], { w: 0.03, loose: true }),
]

function pulldown({ grip = 0.36, kind = 'bar', one = false, under = false } = {}) {
  const f = new Figure([0, 0.5, -0.03], -9).head(-6)
  const s = f.at(0.4)
  const y = s[1] + (grip > 0.3 ? 0.24 : 0.16)
  const z = s[2] + (grip > 0.3 ? 0.12 : 0.25)
  const low = [grip, s[1] + 0.05, s[2] + (grip > 0.3 ? 0.19 : 0.24)]
  const high = [grip, s[1] + 0.52, s[2] + (grip > 0.3 ? 0.06 : 0.17)]
  const flip = (p) => [-p[0], p[1], p[2]]
  if (one) f.arms([[0.2, 0.6, 0.22], swing3([-0.2, y, z], flip(low), flip(high), [-0.7, -0.6, 0.3])], [[0.8, 0, -1], [-0.5, -1, 0]], { flat: [{ palm: [0, -1, 0], fingers: [0, 0, 1] }, null] })
  else f.arms(swing3([grip, y, z], low, high, [0.8, -0.6, 0.4]), grip > 0.3 ? [0.5, -1, 0.1] : [0.35, -1, 0.1], under ? { thumb: 'out' } : {})
  f.legs([0.15, 0.06, 0.3], [0.15, 1, 0.5])
  const props = [seat(f.hip, { back: false }), roll([-0.21, 0.632, 0.2], [0.21, 0.632, 0.2], 0.052), beam([0, 0.632, 0.27], [0, 0.05, 0.46], { w: 0.026 }), beam([0, 0.632, 0.2], [0, 0.632, 0.28], { w: 0.02 }), ground([0, 0.2], [0, 0.8])]
  const c = one ? f.hands[1] : mid(f.hands)
  const top = [c[0] * 0.5, 1.88, 0.22]
  if (kind === 'band') props.push(gallows(1.9, 0.2, { behind: 0.4 }).flat(9).map((q) => ({ ...q, loose: true, grip: false })), both(f.hands, (h) => pulled(h, Z, [0, 1.88, 0.2]).map((t) => ({ ...t, loose: !t.grip }))))
  else if (one) props.push(stirrup(c, Z, top), latTower(top, ring(c, top), 0.3))
  else if (kind === 'v') {
    const knot = add(c, [0, 0.13, 0])
    props.push(both(f.hands, (h) => [rod(add(h, [0, 0, -0.06]), add(h, [0, 0, 0.06]), 0.0145, RUBBER, { grip: true }), SIDES.map((k) => tube(add(h, [0, 0, k * 0.06]), knot, 0.0085))]), latTower(top, knot, 0.3))
  } else if (grip > 0.3) {
    // the long bar with its ends bent down
    props.push(rod(add(c, [-0.27, 0.035, 0]), add(c, [0.27, 0.035, 0]), 0.0135), both(f.hands, (h, k) => tube(add(c, [k * 0.27, 0.035, 0]), add(h, [k * 0.1, -0.042, 0]), 0.0145, RUBBER, { grip: true })), tube(add(c, [0, 0.035, 0]), add(c, [0, 0.08, 0]), 0.009), latTower(top, add(c, [0, 0.08, 0]), 0.3))
  } else props.push(handle(f.hands, 0.12), tube(c, add(c, [0, 0.05, 0]), 0.009), latTower(top, add(c, [0, 0.05, 0]), 0.3))
  return scene(f, props, { az: grip > 0.3 ? -142 : -128, el: 10 })
}

function straightArm() {
  const f = new Figure([0, 0.84, -0.12], 24)
  f.arms(swing3([0.17, 0.83, 0.38], [0.17, 0.74, 0.27], [0.17, 1.42, 0.5], [0.3, -1, -0.3]), [0.3, 0, -1])
  f.legs(FEET, [0.1, 0, 1])
  const c = mid(f.hands)
  return scene(f, [handle(f.hands, 0.08), cable([0, 1.85, 0.85], c, { rest: 0.5 })], { az: -66, ...CLOSE })
}

// ---- Arms ----------------------------------------------------------------------------------------------

function curl(load, { over = false } = {}) {
  const f = new Figure(STAND, 0)
  const props = []
  const wide = { barbell: 0.21, ez: 0.14, rope: 0.05, bar: 0.17, band: 0.2 }[load] ?? 0.21
  const up = [wide, 1.12, 0.31]
  const hold = { thumb: over ? 'in' : load === 'rope' || load === 'hammer' ? 'up' : 'out' }
  if (load === 'dumbbells' || load === 'hammer') {
    // one arm after the other
    f.arms([swing([0.23, 0.73, 0.06], [0.23, 1.14, 0.3], [0, -1, -0.5]), swing([-0.23, 1.14, 0.3], [-0.23, 0.73, 0.06], [0, -0.2, -1])], [[0, -0.2, -1], [0, -1, -0.5]], load === 'hammer' ? {} : hold)
    if (load === 'hammer') props.push(dumbbell(f.hands[0], mv(Z, [0, 0.8, 0.6])), dumbbell(f.hands[1], mv([0, 0.8, 0.6], Z)))
    else props.push(dumbbell(f.hands[0]), dumbbell(f.hands[1]))
  } else f.arms(swing(up, [wide + 0.02, 0.73, 0.13], [0.1, -0.2, -1]), [0.1, -1, -0.5], hold)
  const c = mid(f.hands)
  if (load === 'barbell') props.push(barbell(c, { r: 0.15, half: 0.66, inner: 0.46 }))
  if (load === 'ez') props.push(ezbar(c))
  if (load === 'bar') props.push(handle(f.hands, 0.08), cable([0, 0.12, 0.85], c, { rest: 0.85 }))
  if (load === 'rope') props.push(rope(add(c, [0, -0.13, 0.12]), f.hands), cable([0, 0.12, 0.85], add(c, [0, -0.13, 0.12]), { rest: 0.7 }))
  if (load === 'band') props.push(both(f.hands, (h, s) => pulled(h, X, [s * 0.11, 0.01, 0.04])))
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, props, { az: -44, ...CLOSE })
}

function preacher(load) {
  const f = new Figure([0, 0.52, -0.24], 14)
  f.arms(swing([0.14, 0.99, 0.36], [0.14, 0.58, 0.26], [0, -1, -0.2]), [0.05, -1, 0.35], { thumb: 'out' })
  f.legs([0.17, 0.06, 0.08], [0.25, 1, 0.6])
  const c = mid(f.hands)
  const machine = load !== 'barbell'
  return scene(f, [
    seat(f.hip, { back: false }),
    cushion([0, 0.69, 0.125], [0.23, 0.2, 0.032], { tilt: -42, board: 1 }),
    beam([0, 0.66, 0.16], [0, 0.05, 0.3], { w: 0.03 }),
    ground([0, -0.1], [0, 0.62]),
    ground([-0.22, 0.32], [0.22, 0.32]),
    machine
      ? [handle(f.hands, 0.06, 0.0145), SIDES.map((s) => [beam([s * 0.27, c[1], c[2]], [s * 0.27, 0.72, 0.2], { w: 0.018 }), rod([s * 0.2, c[1], c[2]], [s * 0.28, c[1], c[2]], 0.0145), rod([s * 0.23, 0.72, 0.2], [s * 0.3, 0.72, 0.2], 0.035, DARK), beam([s * 0.27, 0.05, 0.32], [s * 0.27, 0.7, 0.21])]), stack([0, 0.7], [0, 0, -1], { lift: moving(0.2, (k) => 0.24 * (1 - k) + 0.02), high: 1.4, carriage: false })]
      : barbell(c, { r: 0.14, half: 0.6, inner: 0.42 }),
  ], { az: -56 })
}

function concentration() {
  const f = new Figure([0, 0.48, -0.1], 38).head(10)
  f.arms([[0.2, 0.53, 0.22], swing([-0.1, 0.68, 0.38], [-0.14, 0.28, 0.28], [0, -0.3, -1])], [[0.8, 0, -0.4], [0, -1, 0]], { flat: [{ palm: [0, -1, 0], fingers: [-0.4, 0, 1] }, null], thumb: [undefined, 'out'] })
  f.legs([0.25, 0.06, 0.22], [0.5, 1, 0.5], { toes: [0.4, -0.12, 1] })
  return scene(f, [dumbbell(f.hands[1]), cushion([0, 0.35, -0.12], [0.42, 0.032, 0.15]), beam([-0.36, 0.305, -0.12], [0.36, 0.305, -0.12], { w: 0.03 }), SIDES.map((s) => [beam([s * 0.32, 0.3, -0.12], [s * 0.32, 0.05, -0.12]), ground([s * 0.32, -0.32], [s * 0.32, 0.08])])], { az: -34 })
}

function inclineCurl() {
  const f = new Figure([0, 0.47, 0.1], -38)
  const s = f.at(0.4)
  const down = (k) => [k * 0.26, s[1] - 0.53, s[2] + 0.02]
  const up = (k) => [k * 0.26, s[1] - 0.22, s[2] + 0.25]
  f.arms([swing(down(1), up(1), [0, -1, -0.4]), swing(up(-1), down(-1), [0, 0, -1])], [[0, 0, -1], [0, -1, -0.4]], { thumb: 'out' })
  f.legs([0.17, 0.06, 0.5], [0.2, 1, 0.6])
  return scene(f, [seat(f.hip, { tilt: -38, high: 0.38, wide: 0.13 }), dumbbells(f.hands)], { az: -52 })
}

function spider() {
  const f = new Figure([0, 0.66, -0.2], 48).head(-10)
  const s = f.at(0.4)
  f.arms(swing([0.13, s[1] - 0.24, s[2] + 0.26], [0.13, s[1] - 0.53, s[2] + 0.07], [0, -0.3, -1]), [0, -1, -0.1], { thumb: 'out' })
  f.legs([0.14, 0.09, -0.44], [0, -0.1, 1], { toes: [0, -0.7, 1], tiptoe: true })
  return scene(f, [chestPad(f, 0.21, 0.27, 48, [0, 0.05, 0.16], 0.12), ground([0, 0.22], [0, -0.42]), ground([-0.22, 0.22], [0.22, 0.22]), ground([-0.2, -0.42], [0.2, -0.42]), ezbar(mid(f.hands))], { az: -52 })
}

function wrist(over = false) {
  const f = new Figure([0, 0.5, -0.22], 34).head(12)
  f.arms([0.12, over ? 0.66 : 0.64, 0.36], [0.6, -0.3, -1], { thumb: over ? 'in' : 'out' })
  f.legs([0.13, 0.06, 0.2], [0.05, 1, 0.5])
  return scene(f, [seat(f.hip, { back: false }), barbell(add(mid(f.hands), mv([0, 0, 0.03], [0, -0.03, 0.025], [0, 0.03, 0.025])), { r: 0.12, half: 0.56, inner: 0.38 })], { az: -48 })
}

function pushdown(load) {
  const f = new Figure([0, 0.872, -0.04], 9).head(8)
  const w = load === 'bar' ? 0.13 : 0.1
  f.arms(swing([w, 0.79, 0.27], [w, 1.1, 0.27], [0.1, -1, -0.6]), [0.1, 0, -1])
  f.legs(FEET, [0.1, 0, 1])
  const c = mid(f.hands)
  const top = [0, 1.86, 0.5]
  const knot = add(c, [0, 0.16, 0.02])
  const props = load === 'bar' ? [handle(f.hands, 0.08), cable(top, c, { rest: 0.75 })] : load === 'rope' ? [rope(knot, f.hands), cable(top, knot, { rest: 0.6 })] : [both(f.hands, (h) => pulled(h, X, [0, 1.8, 0.4]).map((t) => ({ ...t, loose: !t.grip })))]
  return scene(f, props, { az: -54, ...CLOSE })
}

function overheadExtension(load) {
  if (load === 'cable') {
    const f = new Figure([0, 0.84, 0.0], 26).head(-4)
    f.arms(swing([0.06, 1.55, 0.47], [0.06, 1.45, 0.08], [0.45, 1, 0.5]), [0.45, 1, 0.2], { thumb: [0, 0.2, -1] })
    f.legs([[0.1, 0.09, -0.36], [-0.1, 0.06, 0.24]], [[0, 0, 1], [0, 0, 1]], { toes: [[0, -0.45, 1], [0, -0.12, 1]], tiptoe: [true, false] })
    const knot = mv([0, 1.62, 0.2], [0, 1.47, -0.14])
    return scene(f, [rope(knot, f.hands), cable([0, 1.55, -0.85], knot, { rest: 0.65 })], { az: -62 })
  }
  const f = new Figure(STAND, -3).head(6)
  const high = load === 'band' ? [0.045, 1.62, -0.12] : [0.045, 1.46, -0.22]
  f.arms(swing3(high, [0.045, 1.46, -0.22], [0.045, 1.77, -0.02]), [0.4, 1, 0.35], load === 'band' ? {} : { flat: [{ palm: [-0.35, 1, 0], fingers: [-0.3, 0, -1] }, { palm: [0.35, 1, 0], fingers: [0.3, 0, -1] }] })
  f.legs(FEET, [0.1, 0, 1])
  const c = mid(f.hands)
  const props = load === 'band' ? [rod(add(c, [-0.09, 0, 0]), add(c, [0.09, 0, 0]), 0.0145, RUBBER, { grip: true }), band(c, [0, 1.3, -0.2], [0, 0.95, -0.2], [0, 0.01, -0.06])] : [dumbbell(add(c, [0, -0.075, -0.005]), Y, { size: 1.15 })]
  return scene(f, props, { az: -64, crop: 0.62 })
}

function skullcrusher(load) {
  const w = load === 'ez' ? 0.12 : 0.17
  const { f, props } = lying({ hands: [w, 0.27, -0.25], to: [w, 0.52, -0.09], pole: [0.1, 1, 0.5] })
  props.push(load === 'ez' ? ezbar(mid(f.hands)) : dumbbells(f.hands, Z))
  return scene(f, props, { az: -58, el: 17 })
}

function kickback() {
  const f = new Figure([0, 0.79, -0.2], 62).head(-16)
  f.legs([[0.1, 0.06, 0.2], [-0.1, 0.08, -0.26]], [[0, 0, 1], [0, 0, 1]], { toes: [[0.1, -0.12, 1], [0, -0.35, 1]], tiptoe: [false, true] })
  const thumb = turn([0, -1, 0.05], [0, 0.2, 1])
  // the free hand rests on the front knee
  f.arms([add(f.knees[0], [0.01, 0.075, 0.0]), swing([-0.23, 0.98, -0.36], [-0.23, 0.73, -0.06], [0, 0.4, -1])], [[0.6, 0, -1], [0, 1, -0.4]], { flat: [{ palm: [0, -1, -0.6], fingers: [0, -0.6, 1] }, null], thumb: [undefined, thumb] })
  return scene(f, [dumbbell(f.hands[1], thumb)], { az: -66, el: 17 })
}

// ---- Shoulders --------------------------------------------------------------------------------------------

function lateral(load) {
  const seated = load === 'machine'
  const f = new Figure(seated ? [0, 0.5, 0] : STAND, 0)
  const s = f.at(0.4)
  const props = []
  if (load === 'cable') {
    f.arms([[0.165, s[1] - 0.3, 0.0], swing([-0.68, s[1] + 0.02, 0.06], [-0.14, s[1] - 0.5, 0.15], [-0.6, 0, -1])], [[1, 0, -0.4], [0, -1, -0.3]], { flat: [{ palm: [-1, 0, 0], fingers: [0, -0.4, 1] }, null], thumb: [undefined, Z] })
    const h = f.hands[1]
    const from = [0.72, 0.12, 0.12]
    props.push(stirrup(h, Z, from), cable(from, ring(h, from), { face: [-1, 0, 0], rest: 0.75 }))
  } else if (seated) {
    f.arms(swing([0.42, s[1] + 0.0, 0.25], [0.23, s[1] - 0.27, 0.27], [0.3, -1, -0.3]), [1, 0.05, -0.4])
    props.push(seat(f.hip), both(f.elbows, (e, k) => {
      const at = lerp([k * 0.19, s[1], 0], e, 0.7)
      const out = norm(add(e, [-k * 0.19, -s[1], 0]))
      const off = [-out[1] * k * 0.098, out[0] * k * 0.098, 0]
      const c = add(at, off)
      return [rod(add(c, mul(out, -0.09)), add(c, mul(out, 0.09)), 0.05, CUSHION, { finish: 'pad' }), beam(add(c, mul(out, 0.02)), add([k * 0.2, s[1] - 0.02, -0.3], [0, 0, 0]), { w: 0.018 })]
    }), SIDES.map((k) => [rod([k * 0.2, s[1] - 0.02, -0.36], [k * 0.2, s[1] - 0.02, -0.26], 0.034, DARK), beam([k * 0.2, 0.05, -0.36], [k * 0.2, s[1] + 0.04, -0.36])]), beam([-0.2, s[1] + 0.02, -0.36], [0.2, s[1] + 0.02, -0.36]), ground([-0.26, -0.4], [0.26, -0.4]), stack([0, -0.52], Z, { lift: moving(0.2, (k) => 0.22 * (1 - k) + 0.02), high: 1.5, carriage: false }))
  } else {
    f.arms(swing([0.66, s[1] + 0.02, 0.09], [0.26, s[1] - 0.52, 0.08], [0.3, 0, -1]), [0, -1, -0.5], { thumb: Z })
    if (load === 'dumbbells') props.push(dumbbells(f.hands, Z))
    if (load === 'band') props.push(both(f.hands, (h, k) => pulled(h, Z, [k * 0.13, 0.01, 0.05])))
  }
  f.legs(seated ? [0.17, 0.06, 0.36] : FEET, seated ? [0.15, 1, 0.5] : [0.1, 0, 1])
  return scene(f, props, { az: -24, el: 10 })
}

function frontRaise() {
  const f = new Figure(STAND, 0)
  f.arms([swing([0.22, 0.73, 0.08], [0.19, 1.27, 0.53], [0.4, -1, 0]), swing([-0.19, 1.27, 0.53], [-0.22, 0.73, 0.08], [0, 0, -1])], [[0, 0, -1], [-0.4, -1, 0]])
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, [dumbbells(f.hands)], { az: -56, ...CLOSE })
}

function reverseFly(load) {
  if (load === 'machine') {
    const f = new Figure([0, 0.5, -0.1], 5)
    const s = f.at(0.4)
    f.arms(swing([0.66, s[1] - 0.02, s[2] + 0.02], [0.13, s[1] - 0.02, s[2] + 0.5], [1, -0.3, 0]), [0.2, -0.3, -1])
    f.legs([0.17, 0.06, 0.24], [0.15, 1, 0.5])
    return scene(f, [
      seat(f.hip, { back: false }),
      chestPad(f, 0.27, 0.2, 5, [0, 0.05, 0.4], 0.125),
      ground([0, 0.1], [0, 0.7]),
      flyFrame(f.hands, 0.34),
      stack([0, 0.72], [0, 0, -1], { lift: moving(0.2, (k) => 0.24 * (1 - k) + 0.02), high: 1.66, carriage: false }),
    ], { az: -150, el: 14 })
  }
  if (load === 'cable') {
    const f = new Figure(STAND, 0)
    f.arms(swing([0.66, 1.24, 0.12], [0.08, 1.3, 0.52], [1, -0.4, 0]), [0.2, -0.4, -1])
    f.legs(FEET, [0.1, 0, 1])
    return scene(f, [both(f.hands, (h, k) => { const from = [-k * 0.62, 1.42, 0.8]; return [stirrup(h, Y, from), cable(from, ring(h, from), { face: [0, 0, -1], rest: 0.6 })] })], { az: -152, el: 10 })
  }
  const f = new Figure([0, 0.79, -0.22], 64).head(-18)
  const s = f.at(0.4)
  f.arms(swing([0.67, s[1] - 0.05, s[2] - 0.02], [0.13, s[1] - 0.52, s[2] + 0.03], [1, 0, -0.4]), [0, 1, -0.4])
  f.legs([0.12, 0.06, 0], [0.1, 0, 1])
  return scene(f, [load === 'band' ? both(f.hands, (h, k) => pulled(h, Z, [k * 0.12, 0.01, 0.03])) : dumbbells(f.hands, Z)], { az: -34, el: 26 })
}
/** The arms of a fly machine: upright handles that swing around a post above the shoulders. */
const flyFrame = (hands, z) => [
  both(hands, (h, k) => {
    const pivot = [k * 0.16, 1.5, z]
    const knee = add(h, [0, 0.16, 0])
    return [rod(add(h, [0, -0.08, 0]), add(h, [0, 0.07, 0]), 0.0155, RUBBER, { grip: true }), pipe([add(h, [0, 0.07, 0]), knee, [knee[0], 1.46, knee[2]]], 0.0165), beam([knee[0], 1.46, knee[2]], pivot, { w: 0.021 }), rod(add(pivot, [0, -0.06, 0]), add(pivot, [0, 0.03, 0]), 0.034, DARK)]
  }),
  SIDES.map((k) => [beam([k * 0.16, 0.05, z + Math.sign(z) * 0.12], [k * 0.16, 1.54, z + Math.sign(z) * 0.12], { w: 0.026 }), beam([k * 0.16, 1.52, z], [k * 0.16, 1.52, z + Math.sign(z) * 0.13], { w: 0.026 }), ground([k * 0.24, z - 0.1], [k * 0.24, z + Math.sign(z) * 0.4])]),
  beam([-0.16, 1.5, z + Math.sign(z) * 0.12], [0.16, 1.5, z + Math.sign(z) * 0.12]),
]

function facePull(load) {
  const f = new Figure([0, 0.868, -0.05], -5)
  f.arms(swing([0.23, 1.45, 0.17], [0.06, 1.42, 0.41], [1, -0.4, 0]), [1, 0.05, -0.2], { thumb: load === 'band' ? 'up' : [0.5, 0, -1] })
  f.legs([[0.1, 0.06, 0.16], [-0.1, 0.06, -0.16]], [[0, 0, 1], [0, 0, 1]])
  const knot = mv([0, 1.45, 0.42], [0, 1.44, 0.6])
  return scene(f, load === 'band' ? [both(f.hands, (h) => pulled(h, Y, [0, 1.47, 1.0])), beam([0, 0.05, 1.03], [0, 1.95, 1.03], { w: 0.03, loose: true })] : [rope(knot, f.hands), cable([0, 1.5, 0.95], knot, { rest: 0.35 })], { az: -128, el: 12, ...CLOSE })
}

function pullApart() {
  const f = new Figure(STAND, 0)
  f.arms(swing([0.55, 1.26, 0.3], [0.14, 1.28, 0.52], [0.6, -1, 0]), [0.3, -1, -0.4], { thumb: 'up' })
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, [band(f.hands[0], f.hands[1]), both(f.hands, (h) => tube(add(h, [0, -0.05, 0]), add(h, [0, 0.05, 0]), 0.012, ACCENT, { finish: 'band', grip: true }))], { az: -148, el: 16, ...CLOSE })
}

function uprightRow(load) {
  const f = new Figure(STAND, 0)
  f.arms(swing([0.13, 1.14, 0.2], [0.16, 0.73, 0.15], [1, 0, -0.2]), [1, 0.55, 0])
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, [load === 'barbell' ? barbell(mid(f.hands), { r: 0.15, half: 0.66, inner: 0.46 }) : dumbbells(f.hands)], { az: -30, ...CLOSE })
}

function shrug(load) {
  const up = mv(0, 0.07)
  const f = new Figure(STAND, 4, { shrug: up })
  if (load === 'barbell') f.arms([0.24, 0.72 + up, 0.15], [0.2, 0, -1])
  else f.arms([0.27, 0.72 + up, 0.03], [0.2, 0, -1])
  f.legs(FEET, [0.1, 0, 1])
  return scene(f, [load === 'barbell' ? barbell(mid(f.hands)) : dumbbells(f.hands, Z)], { az: -140, el: 18, crop: 0.42 })
}

function externalRotation() {
  const f = new Figure(STAND, 0)
  f.arms([[0.165, 0.95, 0.0], swing([-0.43, 0.99, 0.13], [0.02, 0.99, 0.19])], [[1, 0, -0.5], [0, -1, -0.8]], { flat: [{ palm: [-1, 0, 0], fingers: [0, -0.4, 1] }, null] })
  f.legs(FEET, [0.1, 0, 1])
  const h = f.hands[1]
  const from = [0.7, 0.99, 0.3]
  return scene(f, [stirrup(h, Y, from), cable(from, ring(h, from), { face: [-1, 0, 0], rest: 0.45 })], { az: -30, ...CLOSE })
}

// ---- Chest on its own ------------------------------------------------------------------------------------------

function butterfly() {
  const f = new Figure([0, 0.5, -0.12], -4)
  const s = f.at(0.4)
  f.arms(swing([0.1, s[1] + 0.0, s[2] + 0.5], [0.62, s[1], s[2] + 0.18], [0.3, -0.4, -1]), [1, -0.1, 0])
  f.legs([0.18, 0.06, 0.28], [0.2, 1, 0.5])
  return scene(f, [seat(f.hip, { tilt: -4 }), flyFrame(f.hands, -0.34), stack([0, -0.66], Z, { lift: moving(0.2, (k) => 0.26 * (1 - k) + 0.02), high: 1.66, carriage: false })], { az: -38, el: 14 })
}

function crossover(from) {
  const f = new Figure([0, 0.84, 0], from === 'high' ? 16 : 4)
  const shut = from === 'high' ? [0.09, 0.93, 0.45] : from === 'low' ? [0.09, 1.24, 0.5] : [0.09, 1.16, 0.52]
  const open = from === 'high' ? [0.6, 1.4, 0.16] : from === 'low' ? [0.58, 0.97, 0.12] : [0.62, 1.2, 0.18]
  f.arms(swing(shut, open, [0.3, -0.6, -1]), [1, -0.1, 0])
  f.legs([[0.1, 0.09, -0.28], [-0.1, 0.06, 0.2]], [[0, 0, 1], [0, 0, 1]], { toes: [[0, -0.45, 1], [0, -0.12, 1]], tiptoe: [true, false] })
  const y = { high: 1.75, low: 0.15 }[from]
  return scene(f, from === 'band' ? [both(f.hands, (h, k) => pulled(h, Y, mv([k * 0.26, 1.14, 0.12], [k * 0.66, 1.2, 0.02]), [k * 0.85, 1.2, -0.5]))] : [both(f.hands, (h, k) => { const at = [k * 0.92, y, -0.25]; return [stirrup(h, [0, 1, 0.3], at), cable(at, ring(h, at), { face: [-k, 0, 0], rest: 0.45 })] })], { az: -32, el: 10, ...CLOSE })
}

function fly(kind, load) {
  const { f, props } = lying({ kind, hands: [0.56, 0.24, 0.06], to: [0.1, 0.5, 0.05], pole: [0.2, -1, 0], poleTo: [1, -0.6, 0] })
  if (load === 'dumbbells') props.push(dumbbells(f.hands, Z))
  else props.push(both(f.hands, (h, k) => { const at = [k * 0.95, 0.14, f.at(0.4)[2] + 0.06]; return [stirrup(h, Z, at), cable(at, ring(h, at), { face: [-k, 0, 0], rest: 0.5 })] }))
  return scene(f, props, { az: -28, el: 24 })
}

function pullover() {
  const { f, props } = lying({ hands: [0.045, 0.2, -0.45], to: [0.045, 0.52, 0.02], pole: [0.8, 0.4, 0], poleTo: [0.9, 0, 0.4], hold: { flat: [{ palm: [-0.35, 1, -0.2], fingers: [-0.3, 0.2, -1] }, { palm: [0.35, 1, -0.2], fingers: [0.3, 0.2, -1] }] } })
  props.push(dumbbell(add(mid(f.hands), mv([0, -0.04, -0.075], [0, 0.085, -0.02])), mv([0, 0.6, 1], [0, 1, 0.1]), { size: 1.15 }))
  return scene(f, props, { az: -62, el: 16 })
}

// ---- Legs on their own -------------------------------------------------------------------------------------------

function legExtension() {
  const f = new Figure([0, 0.55, -0.14], -8).arms([0.24, 0.52, -0.1], [0.4, 0, -1])
  f.legs(swing([0.1, 0.63, 0.6], [0.1, 0.19, 0.24], [0.05, 1, 0.3]), [0.05, 1, 0], { toes: mv([0, 0.9, 0.5], [0, -0.1, 1]) })
  // the roll stays on the shins
  const [, y, z] = moving([0, 0.71, 0.55], (k) => add(f.feet[0], mix([0, 0.08, -0.05], [0, 0.07, 0.095], k)))
  return scene(f, [
    seat(f.hip, { tilt: -8 }),
    roll([-0.2, y, z], [0.2, y, z], 0.045),
    beam([0.235, y, z], [0.235, 0.5, 0.2], { w: 0.02 }),
    rod([0.2, 0.5, 0.2], [0.27, 0.5, 0.2], 0.042, DARK),
    rod([0.17, 0.5, 0.2], [-0.12, 0.42, 0.18], 0.016),
    beam([0.235, 0.05, 0.12], [0.235, 0.5, 0.18]),
    ground([0.235, -0.62], [0.235, 0.3]),
    both(f.hands, (h, s) => [rod(add(h, [0, 0, -0.07]), add(h, [0, 0, 0.07]), 0.0145, RUBBER, { grip: true }), tube(add(h, [0, 0, -0.07]), [s * 0.14, 0.4, -0.2], 0.0125, FRAME)]),
    stack([0, -0.7], Z, { lift: moving(0.24, (k) => 0.28 * (1 - k) + 0.02), high: 1.45, carriage: false }),
  ], { az: -56 })
}

function legCurl(kind) {
  if (kind === 'lying') {
    const f = new Figure([0, 0.52, 0], 88).head(-14).arms([0.17, 0.3, 0.55], [0.7, 0, -1])
    f.legs(swing([0.1, 0.83, -0.4], [0.1, 0.5, -0.79]), [0, -1, -0.2], { toes: turn([0, 0.3, -1], [0, -0.7, -0.7]) })
    const [, y, z] = moving([0, 0.8, -0.3], (k) => add(f.feet[0], mix([0, -0.03, 0.1], [0, 0.1, 0.03], k)))
    return scene(f, [
      bench([0, 0.345, 0.03], 1.1),
      roll([-0.2, y, z], [0.2, y, z], 0.045),
      beam([0.235, y, z], [0.235, 0.46, -0.38], { w: 0.02 }),
      rod([0.2, 0.46, -0.38], [0.27, 0.46, -0.38], 0.042, DARK),
      beam([0.235, 0.05, -0.38], [0.235, 0.46, -0.38]),
      beam([0, 0.3, -0.38], [0.235, 0.3, -0.38], { w: 0.022 }),
      ground([0.235, -0.62], [0.235, 0.66]),
      both(f.hands, (h) => [rod(add(h, [-0.06, 0, 0]), add(h, [0.06, 0, 0]), 0.0145, RUBBER, { grip: true })]),
      beam([-0.24, 0.3, 0.55], [0.24, 0.3, 0.55], { w: 0.012 }),
      stack([0, 0.98], [0, 0, -1], { lift: moving(0.24, (k) => 0.28 * (1 - k) + 0.02), high: 1.35, carriage: false }),
    ], { az: -112, el: 16 })
  }
  if (kind === 'seated') {
    const f = new Figure([0, 0.58, -0.14], -10).arms([0.2, 0.75, 0.19], [0.8, 0, -0.6])
    f.legs(swing([0.1, 0.27, 0.16], [0.1, 0.6, 0.63], [0.05, 1, 0]), [0.05, 1, 0.5], { toes: turn([0, -0.5, 1], [0, 0.8, 0.6]) })
    const [, y, z] = moving([0, 0.24, 0.09], (k) => add(f.feet[0], mix([0, -0.03, -0.07], [0, -0.095, -0.03], k)))
    return scene(f, [
      seat(f.hip, { tilt: -10, high: 0.3 }),
      roll([-0.2, y, z], [0.2, y, z], 0.045),
      roll([-0.2, 0.73, 0.16], [0.2, 0.73, 0.16], 0.045),
      both(f.hands, (h, s) => [rod([s * 0.225, 0.73, 0.16], [s * 0.3, 0.73, 0.16], 0.0145, RUBBER), rod(add(h, [0, 0, -0.06]), add(h, [0, 0, 0.06]), 0.0145, RUBBER, { grip: true })]),
      beam([-0.24, 0.73, 0.17], [-0.24, 0.54, 0.24], { w: 0.018 }),
      beam([-0.24, y, z], [-0.24, 0.54, 0.24], { w: 0.02 }),
      rod([-0.27, 0.54, 0.24], [-0.2, 0.54, 0.24], 0.042, DARK),
      beam([-0.24, 0.05, 0.3], [-0.24, 0.54, 0.25]),
      ground([-0.24, -0.62], [-0.24, 0.4]),
      stack([0, -0.7], Z, { lift: moving(0.24, (k) => 0.28 * (1 - k) + 0.02), high: 1.45, carriage: false }),
    ], { az: -74, el: 8 })
  }
  if (kind === 'standing') {
    const f = new Figure([0, 0.872, 0], 14).arms([0.2, 0.95, 0.42], [0.4, -1, 0])
    f.legs([[0.1, 0.06, 0.02], swing([-0.1, 0.62, -0.32], [-0.1, 0.09, -0.06], [0, 0, 1])], [[0, 0, 1], [0, -1, 0.7]], { toes: [[0, -0.12, 1], turn([0, -0.3, -1], [0, -0.2, 1])] })
    const [, y, z] = moving([0, 0.7, -0.28], (k) => add(f.feet[1], mix([0, 0.08, 0.04], [0, 0.06, -0.09], k)))
    return scene(f, [
      cushion([0, 0.68, 0.145], [0.19, 0.06, 0.034], { board: 1 }),
      beam([0, 0.68, 0.18], [0, 0.68, 0.45], { w: 0.022 }),
      rod([-0.26, 0.95, 0.42], [0.26, 0.95, 0.42], 0.0145, RUBBER, { grip: true }),
      beam([0, 0.05, 0.45], [0, 0.96, 0.45], { w: 0.034 }),
      roll([-0.2, y, z], [-0.03, y, z], 0.045),
      beam([-0.235, y, z], [-0.235, 0.52, 0.05], { w: 0.02 }),
      rod([-0.27, 0.52, 0.05], [-0.2, 0.52, 0.05], 0.042, DARK),
      beam([-0.235, 0.52, 0.06], [-0.05, 0.52, 0.44], { w: 0.02 }),
      ground([-0.26, 0.46], [0.26, 0.46]),
      ground([0, 0.46], [0, -0.42]),
      stack([0, 0.62], [0, 0, -1], { lift: moving(0.24, (k) => 0.28 * (1 - k) + 0.02), high: 1.45, carriage: false }),
    ], { az: -104 })
  }
  if (kind === 'band') {
    const f = new Figure([0, 0.14, 0], 90).head(-26).arms([0.13, 0.014, 0.6], [1, 0, -0.3], { flat: { palm: [0, -1, 0], fingers: [-0.6, 0, 1] } })
    f.legs(swing([0.09, 0.46, -0.35], [0.09, 0.12, -0.78]), [0, -1, -0.3], { toes: turn([0, 0.3, -1], [0, -0.4, -1]) })
    const [, y, z] = moving([0, 0.44, -0.41], (k) => add(f.feet[0], mix([0, -0.02, -0.06], [0, 0.01, -0.07], k)))
    return scene(f, [mat(-0.05), band([-0.14, y, z], [0.14, y, z]), both([[0.14, y, z], [-0.14, y, z]], (h, k) => band(h, [k * 0.06, 0.05, -1.1])), block([0, 0.05, -1.12], [0.1, 0.05, 0.02], { color: DARK })], { az: -108, el: 20 })
  }
  // Kneeling and lowering the body: on the floor or on the bench made for it.
  const y = kind === 'nordic' ? 0 : 0.42
  // everything above the knees turns as one piece
  const lean = mv(38, 4, 66)
  const f = new Figure(moving([0, 0.39 + y, 0.21], () => [0, 0.065 + y + 0.4 * Math.cos(rad(lean)), -0.02 + 0.4 * Math.sin(rad(lean))]), lean).head(-10)
  f.arms(f.at(0.33, 0.19, 0.1), [1, -0.8, 0])
  f.legs([0.09, 0.07 + y, -0.42], [0, -1, 0.55], { toes: [0, -0.35, -1] })
  return scene(
    f,
    kind === 'nordic'
      ? [mat(0, 0.75), roll([-0.22, 0.155, -0.36], [0.22, 0.155, -0.36], 0.042), SIDES.map((k) => [beam([k * 0.25, 0.05, -0.36], [k * 0.25, 0.17, -0.36], { w: 0.018 }), ground([k * 0.25, -0.55], [k * 0.25, -0.17])])]
      : [
          rod([-0.18, 0.345, 0.02], [0.18, 0.345, 0.02], 0.095, CUSHION, { finish: 'pad' }),
          beam([0, 0.3, 0.02], [0, 0.05, 0.05], { w: 0.034 }),
          beam([0, 0.3, 0.0], [0, 0.3, -0.62], { w: 0.03 }),
          ground([0, 0.3], [0, -0.7]),
          ground([-0.26, 0.3], [0.26, 0.3]),
          ground([-0.26, -0.68], [0.26, -0.68]),
          roll([-0.2, 0.585, -0.36], [0.2, 0.585, -0.36], 0.045),
          roll([-0.2, 0.41, -0.33], [0.2, 0.41, -0.33], 0.045),
          block([0, 0.48, -0.56], [0.2, 0.15, 0.012], { color: DARK }),
          beam([0, 0.05, -0.62], [0, 0.6, -0.59]),
          beam([0, 0.585, -0.4], [0, 0.585, -0.59], { w: 0.018 }),
        ],
    { az: -100 },
  )
}

function cableKickback() {
  const f = new Figure([0, 0.865, 0], 26).arms([0.17, 0.98, 0.5], [0.4, -1, 0])
  f.legs([[0.1, 0.06, 0.04], mv([-0.1, 0.42, -0.62], [-0.1, 0.13, 0.06])], [[0, 0, 1], [0, 0.2, 1]], { toes: [[0, -0.12, 1], mv([0, -1, 0.1], [0, -0.3, 1])] })
  const cuff = moving([-0.1, 0.45, -0.58], () => add(f.feet[1], mix([0, 0.04, 0.02], [0, 0.07, -0.02], K)))
  const from = [0, 0.12, 0.72]
  const strap = add(cuff, mul(norm(add(from, mul(cuff, -1))), 0.05))
  return scene(f, [
    rod(add(cuff, [0, -0.022, 0]), add(cuff, [0, 0.022, 0]), 0.052, DARK),
    cable(from, strap, { rest: 0.6 }),
    rod([-0.24, 0.98, 0.5], [0.24, 0.98, 0.5], 0.0145, RUBBER, { grip: true }),
    SIDES.map((s) => beam([s * 0.22, 0.98, 0.5], [s * 0.17, 0.98, 0.84], { w: 0.014 })),
  ], { az: -108 })
}

function calves(load) {
  if (load === 'seated') {
    const f = new Figure([0, 0.55, -0.16], 4).arms([0.17, 0.75, 0.2], [0.7, 0, -1])
    const low = mv(0, -0.07)
    f.legs([0.11, 0.21 + low, 0.17], [0.03, 1, 0.5], { toes: mv([0, -0.6, 1], [0, 0.12, 1]) })
    const pad = f.knees[0][1] + 0.105
    return scene(f, [
      seat(f.hip, { back: false }),
      cushion([0, pad, 0.18], [0.2, 0.036, 0.075], { board: 1 }),
      beam([0, pad + 0.05, 0.18], [0, 0.44, 0.62], { w: 0.026 }),
      both(f.hands, (h) => rod(add(h, [-0.06, 0, 0]), add(h, [0.06, 0, 0]), 0.0145, RUBBER, { grip: true })),
      tube([0, pad + 0.05, 0.2], [0, f.hands[0][1], f.hands[0][2]], 0.0145, FRAME),
      rod([-0.12, f.hands[0][1], f.hands[0][2]], [0.12, f.hands[0][1], f.hands[0][2]], 0.0125),
      loaded([0.03, 0.55 + low * 0.4, 0.46], X, 0.15, 2),
      loaded([-0.03, 0.55 + low * 0.4, 0.46], [-1, 0, 0], 0.15, 2),
      beam([0, 0.05, 0.62], [0, 0.46, 0.62], { w: 0.03 }),
      ground([0, -0.1], [0, 0.7]),
      ground([-0.24, 0.64], [0.24, 0.64]),
      block([0, 0.075, 0.31], [0.2, 0.02, 0.05], { color: DARK }),
      beam([0, 0.05, 0.31], [0, 0.07, 0.31], { w: 0.1 }),
    ], { az: -112 })
  }
  const up = mv(0.12, 0.015)
  const single = load === 'single'
  const f = new Figure([0, 0.876 + up, 0], 2)
  const props = [block([0, 0.028, 0.13], [0.28, 0.028, 0.08], { color: DARK })]
  if (load === 'barbell') {
    const c = onBack(f)
    f.arms(add(c, [0.31, 0, 0]), [0.25, -1, -0.7])
    props.push(barbell(c))
  } else if (load === 'machine') {
    f.arms(f.at(0.44, 0.19, 0.2), [0.6, -1, 0.3], { thumb: 'up' })
    const rise = up - 0.015
    props.push(
      SIDES.map((k) => [
        rod(f.at(0.525, 0.1, k * 0.14), f.at(0.525, -0.11, k * 0.14), 0.045, CUSHION, { finish: 'pad' }),
        beam(f.at(0.53, 0.1, k * 0.14), f.at(0.53, 0.44, k * 0.14), { w: 0.02 }),
        rod(f.at(0.39, 0.19, k * 0.2), f.at(0.5, 0.19, k * 0.2), 0.0145, RUBBER, { grip: true }),
        tube(f.at(0.5, 0.19, k * 0.2), f.at(0.53, 0.2, k * 0.14), 0.0125, FRAME),
        rod([k * 0.16, 0.06, 0.5], [k * 0.16, 1.72, 0.5], 0.0135),
        beam([k * 0.2, 0.05, 0.56], [k * 0.2, 1.74, 0.56], { w: 0.028 }),
        ground([k * 0.27, -0.2], [k * 0.27, 0.8]),
      ]),
      beam(f.at(0.53, 0.44, -0.2), f.at(0.53, 0.44, 0.2)),
      beam([-0.2, 1.73, 0.56], [0.2, 1.73, 0.56]),
      stack([0, 0.68], [0, 0, -1], { lift: 0.02 + rise * 1.4, high: 1.66, carriage: false }),
    )
  } else if (load === 'dumbbells') {
    f.arms([0.28, 0.73 + up, 0], [0.2, 0, -1])
    props.push(dumbbells(f.hands, Z))
  } else if (load === 'band') {
    f.arms(f.at(0.4, 0.17, 0.22), [0.5, -1, 0.2])
    props.push(both(f.hands, (h, k) => pulled(h, X, [k * 0.13, 0.055, 0.13])))
  } else f.arms([0.165, 0.95 + up, 0.0], [1, 0, -0.6], { flat: [{ palm: [-1, 0, 0], fingers: [0, -0.4, 1] }, { palm: [1, 0, 0], fingers: [0, -0.4, 1] }] })
  const toes = mv([0, -0.75, 1], [0, 0.12, 1])
  // the balls of the feet stay on the step
  const { ahead, up: square } = sole(toes)
  const foot = [0.1, 0.056 - ahead[1] * 0.135 + square[1] * 0.058, 0.14 - ahead[2] * 0.135 + square[2] * 0.058]
  f.legs(single ? [[0.09, 0.3 + up, -0.3], [-0.06, foot[1], foot[2]]] : foot, single ? [[0, -0.2, 1], [0, 0, 1]] : [0, 0, 1], { toes: single ? [[0, -0.8, -0.6], toes] : toes, tiptoe: single ? [false, true] : true })
  return scene(f, props, { az: -118, el: 10 })
}

function hipMachine(wide) {
  const f = new Figure([0, 0.5, -0.12], -12).arms([0.24, 0.48, 0.0], [0.5, 0, -1])
  f.legs(wide ? mv([0.42, 0.14, 0.22], [0.16, 0.14, 0.32]) : mv([0.2, 0.14, 0.32], [0.42, 0.14, 0.22]), wide ? mv([0.9, 1, 0.4], [0.15, 1, 0.5]) : mv([0.3, 1, 0.5], [0.9, 1, 0.4]), { toes: wide ? mv([0.5, -0.1, 1], [0.1, -0.1, 1]) : mv([0.1, -0.1, 1], [0.5, -0.1, 1]) })
  const turn = wide ? mv(28, 6) : mv(12, 28)
  const pads = f.knees.map((k, i) => {
    const s = i ? -1 : 1
    const side = (wide ? 0.088 : -0.085) * s
    const c = add(k, [side, 0.0, -0.03])
    return [cushion(c, [0.03, 0.08, 0.1], { turn: s * turn, board: (wide ? 1 : -1) * s }), beam(add(c, [0, -0.07, 0]), [s * 0.1, 0.3, 0.02], { w: 0.018 }), beam([s * 0.1, 0.3, 0.02], [f.feet[i][0], 0.09, f.feet[i][2] - 0.02], { w: 0.018 }), block([f.feet[i][0], 0.068, f.feet[i][2] + 0.05], [0.055, 0.012, 0.12], { turn: s * turn * 0.6, color: DARK })]
  })
  return scene(f, [
    seat(f.hip, { tilt: -12 }),
    pads,
    rod([-0.14, 0.3, 0.02], [0.14, 0.3, 0.02], 0.034, DARK),
    both(f.hands, (h, s) => [rod(add(h, [0, 0, -0.07]), add(h, [0, 0, 0.07]), 0.0145, RUBBER, { grip: true }), tube(add(h, [0, 0, -0.07]), [s * 0.14, 0.38, -0.14], 0.0125, FRAME)]),
    stack([0, -0.68], Z, { lift: moving(0.2, (k) => 0.24 * (1 - k) + 0.02), high: 1.45, carriage: false }),
  ], { az: -14, el: 22 })
}

// ---- Core --------------------------------------------------------------------------------------------------------------

function crunch(kind) {
  if (kind === 'reverse') {
    const f = new Figure(mv([0, 0.17, 0], [0, 0.115, 0], [0, 0.27, -0.03]), mv(-97, -90, -113)).head(mv(8, 6, 24)).arms([0.25, 0.014, 0.0], [0.5, 1, 0], { flat: DOWN })
    f.legs(mv([0.08, 0.6, 0.12], [0.08, 0.44, 0.42], [0.08, 0.68, -0.06]), [0, 0.7, -1], { toes: [0, 0.6, 1] })
    return scene(f, [mat(-0.1)], { az: -62, el: 16 })
  }
  if (kind === 'deadbug') {
    const f = new Figure([0, 0.115, 0], -90).head(6)
    f.arms([swing([0.19, 0.64, -0.38], [0.2, 0.28, -0.85]), swing([-0.2, 0.28, -0.85], [-0.19, 0.64, -0.38])], [[1, 0, 0], [-1, 0, 0]])
    f.legs([mv([0.1, 0.22, 0.78], [0.1, 0.5, 0.38]), mv([-0.1, 0.5, 0.38], [-0.1, 0.22, 0.78])], [[0, 1, 0], [0, 1, 0]], { toes: [mv([0, 1, 0.3], [0, 0.5, 1]), mv([0, 0.5, 1], [0, 1, 0.3])] })
    return scene(f, [mat(0)], { az: -62, el: 20 })
  }
  const f = new Figure([0, 0.115, 0], mv(-84, -89), { bend: mv(42, 6) }).head(mv(10, 6))
  f.arms(add(f.skull, [0.1, -0.02, -0.03]), [1, 0.2, 0.3], { flat: [{ palm: [-1, 0, 0], fingers: [0, 0.3, -1] }, { palm: [1, 0, 0], fingers: [0, 0.3, -1] }] })
  f.legs([0.11, 0.06, 0.4], [0.1, 1, 0], { toes: [0.05, -0.1, 1] })
  return scene(f, [mat(-0.1)], { az: -62, el: 14 })
}

function hangingRaise() {
  const f = new Figure([0, 0.98, 0], -4).arms([0.24, 1.93, 0.0], [1, 0, 0.2])
  f.legs(swing([0.07, 1.06, 0.76], [0.07, 0.19, 0.04], [0, 0, 1]), [0, 1, 0.2], { toes: mv([0, 0.8, 0.8], [0, -0.8, 0.8]) })
  return scene(f, [gallows(1.93, 0, { behind: -0.5 })], { az: -54, el: 8, floor: 0 })
}

function roller() {
  // the knees stay, the body opens over them
  const lean = mv(25, -14, 34)
  const hip = moving([0, 0.44, 0.02], () => [0, 0.079 + 0.4 * Math.cos(rad(lean)), -0.15 + 0.4 * Math.sin(rad(lean))])
  const f = new Figure(hip, mv(72, 62, 76)).head(-12).arms([0.11, 0.1, mv(0.76, 0.21, 0.88)], [0.6, 0.4, -1])
  f.legs([0.1, 0.075, -0.55], [0, -1, 0.5], { toes: [0, -0.4, -1] })
  const c = mid(f.hands)
  return scene(f, [
    mat(-0.3, 0.45),
    rod(add(c, [-0.17, 0, 0]), add(c, [0.17, 0, 0]), 0.0155, RUBBER, { grip: true }),
    rod(add(c, [-0.036, 0, 0]), add(c, [0.036, 0, 0]), 0.098, RUBBER),
    rod(add(c, [-0.04, 0, 0]), add(c, [0.04, 0, 0]), 0.072, ACCENT),
    rod(add(c, [-0.044, 0, 0]), add(c, [0.044, 0, 0]), 0.03, DARK),
  ], { az: -62, el: 16 })
}

function twist() {
  const f = new Figure([0, 0.115, -0.08], -32, { turn: mv(30, -30) }).arms([mv([0.27, 0.34, 0.08], [-0.2, 0.37, 0.13]), mv([0.2, 0.37, 0.13], [-0.27, 0.34, 0.08])].map((h) => add(h, [0, 0.03 * hop(), 0.08 * hop()])), [mv([0.7, 0, -1], [0.4, -1, 0.4]), mv([-0.4, -1, 0.4], [-0.7, 0, -1])])
  f.legs([0.08, 0.24, 0.5], [0.1, 1, 0], { toes: [0, 0.3, 1] })
  return scene(f, [mat(0, 0.7)], { az: -66, el: 20 })
}

/** Held, not moved: only the breath. */
function plank(side) {
  if (side) {
    const f = new Figure(mv([0, 0.36, 0], [0, 0.367, 0]), 0, { roll: 72 })
    f.arms([[0.4, 0.03, 0.24], [-0.06, 0.5, 0.02]], [[0.2, -1, -0.4], [0, 1, -0.2]], { flat: [{ palm: [0, -1, 0], fingers: [0, 0, 1] }, { palm: [0.2, -1, 0], fingers: [-1, -0.2, 0.3] }] })
    f.legs([[-0.72, 0.09, 0.03], [-0.74, 0.2, -0.02]], [[0, 0, 1], [0, 0, 1]], { toes: [0, 0.05, 1] })
    return scene(f, [{ ...mat(0), axes: [[0, 0, -1], Y, X] }], { az: -12, el: 12 })
  }
  const f = new Figure(mv([0, 0.31, 0], [0, 0.317, 0]), 84).head(-14).arms([0.13, 0.03, 0.62], [0.1, -1, -0.5], { flat: { palm: [0, -1, 0], fingers: [-0.1, 0, 1] } })
  f.legs([0.08, 0.11, -0.75], [0, -1, 1], { toes: [0, -1, 0.5], tiptoe: true })
  return scene(f, [mat(-0.05)], { az: -74, el: 6 })
}

function cableCrunch() {
  const f = new Figure([0, 0.46, -0.12], mv(34, 10), { bend: mv(34, 4) }).head(mv(14, 4))
  f.arms(add(f.skull, [0.12, 0.05, 0.04]), [0.9, -0.6, 0.5])
  f.legs([0.1, 0.075, -0.44], [0, -1, 0.6], { toes: [0, -0.35, -1] })
  const knot = add(f.skull, [0, 0.26, 0.12])
  return scene(f, [mat(-0.2, 0.5), rope(knot, f.hands), cable([0, 1.65, 0.75], knot, { rest: 0.35 })], { az: -62 })
}

function pallof() {
  const f = new Figure([0, 0.8, 0], 2).arms(swing([0.02, 1.08, 0.53], [0.02, 1.1, 0.2], [1, -0.5, -0.2]), [1, -0.4, 0])
  f.legs([0.17, 0.06, 0], [0.15, 0, 1], { toes: [0.2, -0.12, 1] })
  const c = mid(f.hands)
  const from = [0.75, 1.08, 0.5]
  return scene(f, [stirrup(c, Y, from), cable(from, ring(c, from), { face: [-1, 0, 0], rest: 0.5 })], { az: -36, ...CLOSE })
}

function abMachine() {
  const f = new Figure([0, 0.5, -0.14], mv(12, -5), { bend: mv(26, 0) }).head(mv(8, 2))
  f.arms(f.at(0.47, 0.2, 0.17), [0.5, -1, 0.5], { thumb: 'up' })
  f.legs([0.14, 0.1, 0.24], [0.1, 1, 0.5])
  return scene(f, [
    seat(f.hip, { tilt: -6 }),
    cushion(f.at(0.3, 0.165), [0.17, 0.05, 0.034], { tilt: mv(38, -5), board: 1 }),
    both(f.hands, (h, k) => {
      const top = f.at(0.56, 0.1, k * 0.24)
      return [tube(f.at(0.42, 0.2, k * 0.17), f.at(0.53, 0.2, k * 0.17), 0.0145, RUBBER, { grip: true }), pipe([f.at(0.53, 0.2, k * 0.17), f.at(0.57, 0.17, k * 0.2), top], 0.0145), beam(top, [k * 0.26, 0.86, -0.4], { w: 0.02 }), beam(top, f.at(0.3, 0.2, k * 0.17), { w: 0.014 }), rod([k * 0.22, 0.86, -0.4], [k * 0.3, 0.86, -0.4], 0.036, DARK), beam([k * 0.26, 0.05, -0.42], [k * 0.26, 0.9, -0.42]), ground([k * 0.26, -0.6], [k * 0.26, 0.05])]
    }),
    roll([-0.2, 0.19, 0.17], [0.2, 0.19, 0.17], 0.042),
    beam([0, 0.19, 0.17], [0, 0.05, 0.1], { w: 0.018 }),
    stack([0, -0.64], Z, { lift: moving(0.2, (k) => 0.24 * (1 - k) + 0.02), high: 1.5, carriage: false }),
  ], { az: -56 })
}

// ---- The list ------------------------------------------------------------------------------------------------------------

export const POSES = {
  Barbell_Glute_Bridge: () => bridge({ load: 'barbell' }),
  Barbell_Hip_Thrust: () => thrust('barbell'),
  Single_Leg_Glute_Bridge: () => bridge({ single: true }),
  Butt_Lift_Bridge: () => bridge(),
  Pull_Through: () => hinge('cable'),
  dumbbell_hip_thrust: () => thrust('dumbbell'),
  machine_hip_thrust: () => thrust('machine'),
  Band_Good_Morning: () => hinge('band'),
  'Stiff-Legged_Barbell_Deadlift': () => hinge('barbell', { tilt: 80, stiff: true }),
  Good_Morning: () => hinge('back'),
  Romanian_Deadlift: () => hinge('barbell', { tilt: 60 }),
  Sumo_Deadlift: () => deadlift('sumo'),
  single_leg_rdl: singleLegHinge,
  'Stiff-Legged_Dumbbell_Deadlift': () => hinge('dumbbells', { tilt: 78, stiff: true }),
  kettlebell_swing: swingBell,
  Barbell_Deadlift: () => deadlift('floor'),
  Rack_Pulls: () => deadlift('rack'),
  Hyperextensions_Back_Extensions: hyperextension,
  Trap_Bar_Deadlift: () => deadlift('trap'),

  Leverage_Iso_Row: () => machineRow(),
  band_row: bandRow,
  Bent_Over_Barbell_Row: () => row('barbell'),
  'Reverse_Grip_Bent-Over_Rows': () => row('barbell', { grip: 0.18, tilt: 48, under: true }),
  pendlay_row: () => row('barbell', { tilt: 82, low: true }),
  'T-Bar_Row_with_Handle': () => row('tbar', { grip: 0.1, tilt: 52 }),
  Inverted_Row_with_Straps: invertedRow,
  'Seated_One-arm_Cable_Pulley_Rows': () => cableRow({ one: true }),
  Seated_Cable_Rows: () => cableRow(),
  'One-Arm_Dumbbell_Row': oneArmRow,
  Dumbbell_Incline_Row: () => inclineRow('dumbbells'),
  'Bent_Over_Two-Dumbbell_Row': () => row('dumbbells', { grip: 0.24 }),
  Leverage_High_Row: () => machineRow({ high: true }),
  'Lying_T-Bar_Row': () => inclineRow('bar'),
  Smith_Machine_Bent_Over_Row: () => row('smith'),

  'Bench_Press_-_With_Bands': () => standingPush('band'),
  'Barbell_Bench_Press_-_Medium_Grip': () => press('flat', 'barbell'),
  Decline_Barbell_Bench_Press: () => press('decline', 'barbell'),
  'Barbell_Incline_Bench_Press_-_Medium_Grip': () => press('incline', 'barbell'),
  'Dips_-_Chest_Version': () => dips({ lean: 28 }),
  Pushups: () => pushup(),
  'Push-Ups_With_Feet_Elevated': () => pushup('feet'),
  'Incline_Push-Up': () => pushup('hands'),
  Cable_Chest_Press: () => standingPush('cable'),
  Dumbbell_Bench_Press: () => press('flat', 'dumbbells'),
  Dumbbell_Bench_Press_with_Neutral_Grip: () => press('flat', 'neutral'),
  Decline_Dumbbell_Bench_Press: () => press('decline', 'dumbbells'),
  Incline_Dumbbell_Press: () => press('incline', 'dumbbells'),
  Machine_Bench_Press: () => machinePress(),
  Leverage_Chest_Press: () => machinePress({ plates: true }),
  Leverage_Incline_Chest_Press: () => machinePress({ plates: true, up: 0.5, tilt: -24 }),
  Smith_Machine_Bench_Press: () => press('flat', 'smith'),
  Smith_Machine_Incline_Bench_Press: () => press('incline', 'smith'),
  'Close-Grip_Barbell_Bench_Press': () => press('flat', 'barbell', { grip: 0.12 }),
  Floor_Press: () => press('floor', 'barbell', { grip: 0.2 }),
  'Dips_-_Triceps_Version': () => dips({ lean: 3 }),
  Dumbbell_Floor_Press: () => press('floor', 'neutral', { grip: 0.18 }),
  Dip_Machine: () => dips({ machine: true }),

  Thigh_Abductor: () => hipMachine(true),
  Ab_Roller: roller,
  Hanging_Leg_Raise: hangingRaise,
  Crunches: () => crunch(),
  Dead_Bug: () => crunch('deadbug'),
  Reverse_Crunch: () => crunch('reverse'),
  Russian_Twist: twist,
  Side_Bridge: () => plank(true),
  Plank: () => plank(),
  Cable_Crunch: cableCrunch,
  Pallof_Press: pallof,
  Ab_Crunch_Machine: abMachine,
  Thigh_Adductor: () => hipMachine(false),

  band_curl: () => curl('band'),
  Reverse_Barbell_Curl: () => curl('barbell', { over: true }),
  Barbell_Curl: () => curl('barbell'),
  Preacher_Curl: () => preacher('barbell'),
  Standing_Biceps_Cable_Curl: () => curl('bar'),
  'Cable_Hammer_Curls_-_Rope_Attachment': () => curl('rope'),
  Hammer_Curls: () => curl('hammer'),
  Concentration_Curls: concentration,
  Dumbbell_Bicep_Curl: () => curl('dumbbells'),
  Incline_Dumbbell_Curl: inclineCurl,
  Spider_Curl: spider,
  'EZ-Bar_Curl': () => curl('ez'),
  Machine_Preacher_Curls: () => preacher('machine'),

  'Calf_Raises_-_With_Bands': () => calves('band'),
  Standing_Barbell_Calf_Raise: () => calves('barbell'),
  single_leg_calf_raise: () => calves('single'),
  Standing_Dumbbell_Calf_Raise: () => calves('dumbbells'),
  Calf_Press_On_The_Leg_Press_Machine: () => legPress({ calf: true }),
  Seated_Calf_Raise: () => calves('seated'),
  Standing_Calf_Raises: () => calves('machine'),

  'Cross_Over_-_With_Bands': () => crossover('band'),
  Cable_Crossover: () => crossover('high'),
  Low_Cable_Crossover: () => crossover('low'),
  Flat_Bench_Cable_Flyes: () => fly('flat', 'cable'),
  Incline_Cable_Flye: () => fly('incline', 'cable'),
  Dumbbell_Flyes: () => fly('flat', 'dumbbells'),
  Incline_Dumbbell_Flyes: () => fly('incline', 'dumbbells'),
  'Straight-Arm_Dumbbell_Pullover': pullover,
  Butterfly: butterfly,

  'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench': () => wrist(),
  'Palms-Down_Wrist_Curl_Over_A_Bench': () => wrist(true),
  'One-Legged_Cable_Kickback': cableKickback,
  band_leg_curl: () => legCurl('band'),
  Natural_Glute_Ham_Raise: () => legCurl('nordic'),
  Lying_Leg_Curls: () => legCurl('lying'),
  Seated_Leg_Curl: () => legCurl('seated'),
  Standing_Leg_Curl: () => legCurl('standing'),
  Glute_Ham_Raise: () => legCurl('bench'),
  'Straight-Arm_Pulldown': straightArm,
  Leg_Extensions: legExtension,

  Band_Pull_Apart: pullApart,
  band_face_pull: () => facePull('band'),
  'Back_Flyes_-_With_Bands': () => reverseFly('band'),
  'Lateral_Raise_-_With_Bands': () => lateral('band'),
  Upright_Barbell_Row: () => uprightRow('barbell'),
  External_Rotation_with_Cable: externalRotation,
  Face_Pull: () => facePull('cable'),
  Cable_Rear_Delt_Fly: () => reverseFly('cable'),
  Cable_Seated_Lateral_Raise: () => lateral('cable'),
  Front_Dumbbell_Raise: frontRaise,
  Reverse_Flyes: () => reverseFly('dumbbells'),
  Side_Lateral_Raise: () => lateral('dumbbells'),
  Reverse_Machine_Flyes: () => reverseFly('machine'),
  machine_lateral_raise: () => lateral('machine'),
  Barbell_Shrug: () => shrug('barbell'),
  Standing_Dumbbell_Upright_Row: () => uprightRow('dumbbells'),
  Dumbbell_Shrug: () => shrug('dumbbells'),

  band_pushdown: () => pushdown('band'),
  band_overhead_triceps: () => overheadExtension('band'),
  Bench_Dips: benchDips,
  Triceps_Pushdown: () => pushdown('bar'),
  'Triceps_Pushdown_-_Rope_Attachment': () => pushdown('rope'),
  Cable_Rope_Overhead_Triceps_Extension: () => overheadExtension('cable'),
  Lying_Dumbbell_Tricep_Extension: () => skullcrusher('dumbbells'),
  Tricep_Dumbbell_Kickback: kickback,
  Standing_Dumbbell_Triceps_Extension: () => overheadExtension('dumbbell'),
  'EZ-Bar_Skullcrusher': () => skullcrusher('ez'),
  Machine_Triceps_Extension: () => machinePress({ triceps: true }),

  'Squats_-_With_Bands': () => squat('band'),
  Barbell_Lunge: () => lunge('barbell', { step: 'front' }),
  Box_Squat: () => squat('box'),
  Front_Barbell_Squat: () => squat('front'),
  Barbell_Walking_Lunge: () => lunge('barbell', { tall: 0.07, step: 'rear' }),
  Barbell_Squat: () => squat('barbell'),
  bodyweight_reverse_lunge: () => lunge('chest', { tilt: 14, step: 'rear' }),
  Bodyweight_Squat: () => squat('hands'),
  bodyweight_split_squat: () => lunge('hips'),
  Dumbbell_Lunges: () => lunge('dumbbells', { step: 'front' }),
  Dumbbell_Rear_Lunge: () => lunge('dumbbells', { tilt: 18, step: 'rear' }),
  bulgarian_split_squat: () => lunge('dumbbells', { rear: 'bench', tilt: 14 }),
  Goblet_Squat: () => squat('goblet'),
  Dumbbell_Squat: () => squat('dumbbells'),
  Split_Squat_with_Dumbbells: () => lunge('dumbbells', { tilt: 2 }),
  Dumbbell_Step_Ups: () => lunge('dumbbells', { rear: 'box', tilt: 10, tall: 0.32 }),
  Leg_Press: () => legPress(),
  leg_press_single_leg: () => legPress({ single: true }),
  Hack_Squat: hack,
  Smith_Machine_Squat: () => squat('smith'),

  'Band_Assisted_Pull-Up': () => pullup({ extra: 'band' }),
  band_lat_pulldown: () => pulldown({ grip: 0.24, kind: 'band' }),
  Pullups: () => pullup(),
  'Chin-Up': () => pullup({ grip: 0.14, under: true }),
  Weighted_Pull_Ups: () => pullup({ extra: 'plate' }),
  One_Arm_Lat_Pulldown: () => pulldown({ grip: 0.2, one: true }),
  'Close-Grip_Front_Lat_Pulldown': () => pulldown({ grip: 0.1 }),
  'Wide-Grip_Lat_Pulldown': () => pulldown(),
  Underhand_Cable_Pulldowns: () => pulldown({ grip: 0.19, under: true }),
  'V-Bar_Pulldown': () => pulldown({ grip: 0.05, kind: 'v' }),
  assisted_pull_up_machine: () => pullup({ extra: 'machine' }),

  'Shoulder_Press_-_With_Bands': () => overhead('band'),
  landmine_press: landmine,
  Push_Press: () => overhead('barbell', { dip: 0.13 }),
  Seated_Barbell_Military_Press: () => overhead('barbell', { seated: true }),
  Standing_Military_Press: () => overhead('barbell'),
  'Handstand_Push-Ups': handstand,
  pike_push_up: () => pushup('pike'),
  Arnold_Dumbbell_Press: () => overhead('arnold', { seated: true }),
  Dumbbell_Shoulder_Press: () => overhead('dumbbells', { seated: true }),
  Standing_Dumbbell_Press: () => overhead('dumbbells'),
  Machine_Shoulder_Military_Press: () => overhead('machine', { seated: true }),
  Smith_Machine_Overhead_Shoulder_Press: () => overhead('smith', { seated: true }),
}

/**
 * The scene of an exercise: as pictured, or at `k` (0 to 1) between the ends of its movement.
 * `id` is the library id without its prefix.
 */
export function pose(id, k = null) {
  K = k
  try {
    return POSES[id]?.() ?? null
  } finally {
    K = null
  }
}
