// Where the muscles lie on the skin. Each part of the body is rolled out flat: degrees around
// it (0 in front, plus to the outside) and the way along it, so a muscle is a simple outline.
// The outlines colour the trained muscle and raise the relief between one muscle and the next.

import { cross, dot, len, mul, norm, sub } from './makehuman.mjs'

/**
 * chart: outline in degrees and along the part. `lift` is how far the muscle stands out in
 * metres, `soft` how wide its slope is. `id` 0 only shapes the skin.
 */
const OUTLINES = [
  // ---- torso: height above the hips in metres
  { on: 'torso', name: 'chest', lift: 0.0075, soft: 0.013, line: [[3.5, 0.442], [3, 0.36], [4, 0.288], [14, 0.263], [30, 0.254], [45, 0.266], [57, 0.292], [66, 0.33], [78, 0.355], [90, 0.4], [80, 0.436], [66, 0.447], [45, 0.452], [22, 0.452]] },
  ...[[0.25, 0.209, 29, 30], [0.204, 0.163, 30, 29], [0.158, 0.115, 29, 27], [0.108, 0.0, 26, 13]].map(([top, low, a, b]) => ({ on: 'torso', name: 'abs', lift: 0.0062, soft: 0.009, line: [[2.6, top], [a, top], [a + 1, (top + low) / 2], [b, low], [2.6, low]] })),
  { on: 'torso', name: 'obliques', lift: 0.0032, soft: 0.012, line: [[34, 0.215], [48, 0.2], [66, 0.18], [92, 0.165], [104, 0.12], [98, 0.095], [70, 0.075], [45, 0.03], [30, 0.03], [31, 0.12]] },
  // the ribs' saw teeth below the armpit
  ...[[0.292, 60, 80], [0.262, 54, 77], [0.233, 48, 74]].map(([y, a, b]) => ({ on: 'torso', name: 'serratus', lift: 0.0036, soft: 0.006, line: [[a, y - 0.012], [a + 6, y - 0.018], [b, y + 0.012], [b, y + 0.03], [a + 12, y + 0.012]] })),
  { on: 'torso', name: 'lats', lift: 0.0062, soft: 0.017, line: [[90, 0.352], [83, 0.315], [82, 0.27], [87, 0.225], [98, 0.185], [118, 0.15], [142, 0.118], [166, 0.098], [168, 0.17], [164, 0.238], [150, 0.262], [132, 0.283], [118, 0.312], [108, 0.342]] },
  { on: 'torso', name: 'midBack', lift: 0.0058, soft: 0.012, line: [[131, 0.408], [112, 0.432], [100, 0.41], [102, 0.362], [116, 0.326], [132, 0.292], [150, 0.27], [163, 0.254], [150, 0.33]] },
  { on: 'torso', name: 'trapsLow', lift: 0.0045, soft: 0.012, line: [[177, 0.41], [142, 0.41], [150, 0.352], [162, 0.29], [177, 0.225]] },
  { on: 'torso', name: 'traps', lift: 0.0055, soft: 0.013, line: [[177, 0.414], [140, 0.416], [118, 0.443], [98, 0.452], [78, 0.472], [62, 0.482], [66, 0.51], [90, 0.545], [120, 0.565], [177, 0.565]] },
  { on: 'torso', name: 'lowerBack', lift: 0.006, soft: 0.011, line: [[176.5, 0.235], [168, 0.235], [160, 0.19], [152, 0.14], [150, 0.09], [156, 0.05], [166, 0.03], [176.5, 0.03]] },
  { on: 'torso', name: 'abductors', lift: 0.003, soft: 0.015, line: [[62, 0.075], [84, 0.1], [112, 0.108], [132, 0.088], [122, 0.03], [104, -0.03], [76, -0.05], [64, 0.0]] },
  { on: 'torso', name: 'neck', lift: 0.004, soft: 0.007, line: [[5, 0.455], [16, 0.455], [42, 0.5], [88, 0.575], [72, 0.58], [36, 0.53]] },
  // seen from behind: sideways and height in metres
  { on: 'behind', name: 'glutes', lift: 0.004, soft: 0.02, line: [[0.008, 0.08], [0.045, 0.104], [0.09, 0.098], [0.122, 0.06], [0.135, 0], [0.125, -0.045], [0.085, -0.082], [0.04, -0.086], [0.008, -0.07]] },

  // ---- arm: share of the way from shoulder to elbow
  ...[
    [[-44, -0.2], [-34, 0.06], [-10, 0.22], [14, 0.32], [40, 0.42], [58, 0.46], [36, 0.1], [22, -0.3], [-20, -0.42]],
    [[25, -0.36], [40, 0.1], [61, 0.46], [74, 0.56], [92, 0.48], [108, 0.12], [112, -0.36], [70, -0.5]],
    [[115, -0.36], [111, 0.12], [97, 0.45], [128, 0.33], [156, 0.18], [186, 0.02], [200, -0.16], [165, -0.4]],
  ].map((line) => ({ on: 'arm', name: 'shoulders', lift: 0.0045, soft: 0.01, line })),
  { on: 'arm', name: 'biceps', lift: 0.0062, soft: 0.01, line: [[-66, 0.36], [-46, 0.2], [-12, 0.25], [18, 0.36], [34, 0.48], [36, 0.6], [22, 0.76], [-4, 0.88], [-34, 0.91], [-56, 0.82], [-70, 0.6]] },
  { on: 'arm', name: 'brachialis', lift: 0.0032, soft: 0.008, line: [[42, 0.52], [66, 0.6], [74, 0.78], [60, 0.95], [30, 0.94], [16, 0.88], [32, 0.76]] },
  { on: 'arm', name: 'triceps', lift: 0.0058, soft: 0.01, line: [[80, 0.6], [100, 0.5], [130, 0.38], [158, 0.24], [168, 0.3], [164, 0.52], [150, 0.74], [122, 0.86], [92, 0.8]] },
  { on: 'arm', name: 'triceps', lift: 0.0058, soft: 0.01, line: [[171, 0.26], [190, 0.08], [222, 0.2], [246, 0.36], [258, 0.56], [250, 0.76], [222, 0.84], [198, 0.72], [172, 0.5]] },
  { on: 'arm', name: 'triceps', lift: 0.0016, soft: 0.008, line: [[168, 0.56], [196, 0.76], [216, 0.88], [184, 0.99], [146, 0.9], [156, 0.76]] },
  // ---- forearm: from elbow to wrist
  { on: 'fore', name: 'forearms', lift: 0.0045, soft: 0.009, line: [[-152, 0.08], [-100, 0.0], [-56, 0.05], [-18, 0.2], [-10, 0.5], [-24, 0.78], [-70, 0.84], [-128, 0.7], [-156, 0.4]] },
  { on: 'fore', name: 'forearms', lift: 0.0052, soft: 0.009, line: [[-8, 0.06], [24, -0.12], [62, -0.14], [70, 0.2], [52, 0.5], [22, 0.68], [-2, 0.5]] },
  { on: 'fore', name: 'forearms', lift: 0.0045, soft: 0.009, line: [[76, -0.02], [120, -0.02], [172, 0.1], [186, 0.4], [168, 0.72], [112, 0.82], [62, 0.62], [76, 0.25]] },

  // ---- thigh: from hip to knee
  { on: 'thigh', name: 'quads', lift: 0.0058, soft: 0.013, line: [[-8, 0.02], [20, -0.06], [32, 0.2], [30, 0.5], [18, 0.76], [6, 0.86], [-7, 0.8], [-20, 0.5], [-20, 0.2]] },
  { on: 'thigh', name: 'quads', lift: 0.0062, soft: 0.013, line: [[36, 0.1], [62, 0.02], [98, 0.15], [106, 0.45], [98, 0.74], [72, 0.88], [40, 0.89], [22, 0.82], [34, 0.5], [37, 0.25]] },
  { on: 'thigh', name: 'quads', lift: 0.0078, soft: 0.012, line: [[-25, 0.5], [-46, 0.54], [-72, 0.7], [-78, 0.85], [-58, 0.96], [-28, 0.95], [-9, 0.86], [-14, 0.7]] },
  { on: 'thigh', name: 'kneecap', lift: 0.0045, soft: 0.008, line: [[-16, 0.97], [4, 0.92], [24, 0.97], [22, 1.06], [4, 1.1], [-14, 1.06]] },
  { on: 'thigh', name: 'adductors', lift: 0.0045, soft: 0.013, line: [[-26, 0.08], [-24, 0.46], [-48, 0.5], [-76, 0.66], [-98, 0.72], [-114, 0.45], [-118, 0.1], [-80, 0.0]] },
  { on: 'thigh', name: 'hamstrings', lift: 0.0058, soft: 0.013, line: [[112, 0.18], [142, 0.1], [177, 0.12], [178, 0.6], [164, 0.84], [138, 1.02], [122, 1.0], [110, 0.6]] },
  { on: 'thigh', name: 'hamstrings', lift: 0.0058, soft: 0.013, line: [[182, 0.12], [216, 0.12], [238, 0.2], [244, 0.5], [250, 0.8], [240, 1.04], [218, 1.02], [194, 0.84], [182, 0.6]] },
  // ---- shin: from knee to ankle
  { on: 'shin', name: 'calves', lift: 0.0062, soft: 0.011, line: [[178, 0.02], [142, -0.02], [112, 0.08], [101, 0.24], [110, 0.42], [140, 0.5], [168, 0.48], [178, 0.36]] },
  { on: 'shin', name: 'calves', lift: 0.007, soft: 0.011, line: [[182, 0.02], [215, -0.02], [250, 0.05], [270, 0.2], [265, 0.42], [236, 0.57], [204, 0.56], [183, 0.4]] },
  { on: 'shin', name: 'soleus', lift: 0.0036, soft: 0.01, line: [[98, 0.3], [106, 0.46], [140, 0.55], [180, 0.5], [202, 0.6], [238, 0.61], [264, 0.5], [262, 0.66], [222, 0.82], [180, 0.86], [136, 0.8], [98, 0.6]] },
  { on: 'shin', name: 'shins', lift: 0.0042, soft: 0.009, line: [[8, 0.1], [34, 0.04], [56, 0.16], [58, 0.45], [40, 0.7], [16, 0.82], [4, 0.6], [6, 0.3]] },
]

/** Numbers in the picture of muscles; 0 is plain skin. */
export const NAMES = ['', ...new Set(OUTLINES.map((o) => o.name))]

export function charts(J) {
  const perp = (d, r) => norm(sub(r, mul(d, dot(r, d))))
  const s = J['upperarm01.L']
  const e = J['lowerarm01.L']
  const w = J['wrist.L']
  const h = J['upperleg01.L']
  const k = J['lowerleg01.L']
  const a = J['foot.L']
  const arm = norm(sub(e, s))
  const fore = norm(sub(w, e))
  const thigh = norm(sub(k, h))
  const shin = norm(sub(a, k))
  const roll = (from, axis, front, length, round, inside) => {
    let side = cross(axis, front)
    if (side[0] < 0) side = mul(side, -1)
    // The same place in metres for distances: `round` is a typical radius of the part.
    const flat = (Math.PI / 180) * round
    return { map: (p) => { const q = sub(p, from); return [(Math.atan2(dot(q, side), dot(q, front)) * 180) / Math.PI, dot(q, axis) / length] }, size: [flat, length], inside }
  }
  const down = (p) => dot(sub(p, s), arm) / len(sub(e, s))
  const off = (p) => len(sub(sub(p, s), mul(arm, dot(sub(p, s), arm))))
  return {
    torso: roll([0, 0, -0.012], [0, 1, 0], [0, 0, 1], 1, 0.12, (p) => p[1] > -0.09 && p[0] < 0.215),
    behind: { map: (p) => [p[0], p[1]], size: [1, 1], inside: (p, n) => p[1] < 0.12 && p[1] > -0.1 && p[2] < 0 && n[2] < 0.35 },
    arm: roll(s, arm, perp(arm, fore), len(sub(e, s)), 0.05, (p) => p[0] > 0.12 && down(p) > -0.55 && down(p) < 1.05 && off(p) < 0.12),
    fore: roll(e, fore, perp(fore, mul(arm, -1)), len(sub(w, e)), 0.04, (p) => down(p) > 0.8 && p[1] > J['wrist.L'][1] - 0.02),
    thigh: roll(h, thigh, perp(thigh, [0, 0, 1]), len(sub(k, h)), 0.08, (p) => p[1] < 0.03 && p[1] > k[1] - 0.06 && p[0] < 0.25),
    shin: roll(k, shin, perp(shin, [0, 0, 1]), len(sub(a, k)), 0.052, (p) => p[1] < k[1] + 0.03 && p[1] > a[1]),
  }
}

const ready = OUTLINES.map((o) => {
  const xs = o.line.map((q) => q[0])
  return { ...o, id: NAMES.indexOf(o.name), from: Math.min(...xs), to: Math.max(...xs) }
})

/** Metres to the outline, positive inside. */
function inside(line, [x, y], [sx, sy]) {
  let best = Infinity
  let odd = false
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, ay] = line[i]
    const [bx, by] = line[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd
    const ex = (bx - ax) * sx
    const ey = (by - ay) * sy
    const px = (x - ax) * sx
    const py = (y - ay) * sy
    const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey)))
    best = Math.min(best, (px - ex * t) ** 2 + (py - ey * t) ** 2)
  }
  return Math.sqrt(best) * (odd ? 1 : -1)
}

/** The muscle at a point of the left or right half: number, metres to its border, height of the relief. */
export function muscleAt(all, p, n) {
  const q = [Math.abs(p[0]), p[1], p[2]]
  const m = [p[0] < 0 ? -n[0] : n[0], n[1], n[2]]
  let id = 0
  let depth = 0
  let lift = 0
  for (const o of ready) {
    const c = all[o.on]
    if (!c.inside(q, m)) continue
    let [x, y] = c.map(q)
    if (o.on !== 'behind') {
      while (x < o.from - 90) x += 360
      while (x > o.to + 270) x -= 360
      if (x > o.to && x - 360 >= o.from - 60) x -= 360
    }
    const d = inside(o.line, [x, y], c.size)
    if (d <= 0) continue
    lift = Math.max(lift, o.lift * (1 - Math.exp(-((d / o.soft) ** 1.3))))
    if (d > depth) [id, depth] = [o.id, d]
  }
  return { id, depth, lift }
}

