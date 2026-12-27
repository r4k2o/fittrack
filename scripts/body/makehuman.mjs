// The athlete in his rest pose, from MakeHuman's base mesh and morph targets (CC0 since 2020).
// Everything comes out in the units of src/figure: metres, hips at the origin, facing +z.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { add, cross, dot, len, mul, norm, sub } from '../../src/figure/vec.js'

/** Hip to ankle in src/figure/figure.js; the rest follows and matches within a centimetre. */
const LEG = 0.8

const sides = (list) => list.flatMap(([name, w]) => ['l', 'r'].map((s) => [`armslegs/${s}-${name}`, w]))
/** Young, lean and trained. */
const MORPHS = [
  ['macrodetails/caucasian-male-young', 1],
  ...[
    ['averageweight', 0.6],
    ['minweight', 0.4],
  ].flatMap(([k, w]) => [
    [`macrodetails/universal-male-young-maxmuscle-${k}`, w],
    [`macrodetails/proportions/male-young-maxmuscle-${k}-idealproportions`, w],
  ]),
  ['torso/torso-muscle-dorsi-incr', 0.7],
  ['torso/torso-muscle-pectoral-incr', 0.8],
  ['torso/torso-vshape-incr', 0.35],
  ['stomach/stomach-tone-incr', 1],
  ...sides([
    ['upperarm-muscle-incr', 0.7],
    ['upperarm-shoulder-muscle-incr', 0.8],
    ['lowerarm-muscle-incr', 0.6],
    ['upperleg-muscle-incr', 0.7],
    ['lowerleg-muscle-incr', 0.8],
  ]),
]

/** The bones kept for the app; everything finer (face, toes, palm) follows the one it hangs on. */
const SIDE = ['clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', ...[1, 2, 3, 4, 5].flatMap((f) => [1, 2, 3].map((k) => `finger${f}-${k}`)), 'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toe']
export const BONES = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'head', ...['L', 'R'].flatMap((s) => SIDE.map((b) => `${b}.${s}`))]

function kept(bone) {
  if (BONES.includes(bone)) return bone
  const [name, side] = bone.split('.')
  if (name === 'pelvis') return 'root'
  if (name === 'breast') return 'spine02'
  if (name === 'neck03') return 'neck02'
  if (name.startsWith('metacarpal')) return `wrist.${side}`
  if (name.startsWith('toe')) return `toe.${side}`
  return 'head'
}

export function athlete(data) {
  const v = []
  const uv = []
  const groups = {}
  let group = null
  for (const line of readFileSync(join(data, '3dobjs/base.obj'), 'utf8').split('\n')) {
    const p = line.trim().split(/\s+/)
    if (p[0] === 'v') v.push(p.slice(1, 4).map(Number))
    else if (p[0] === 'vt') uv.push(p.slice(1, 3).map(Number))
    else if (p[0] === 'g') group = groups[p[1]] ??= []
    else if (p[0] === 'f') group.push(p.slice(1).map((x) => x.split('/').map((n) => n - 1)))
  }
  for (const [file, w] of MORPHS)
    for (const line of readFileSync(join(data, 'targets', `${file}.target`), 'utf8').split('\n')) {
      if (!line || line[0] === '#') continue
      const [i, x, y, z] = line.trim().split(/\s+/).map(Number)
      v[i] = add(v[i], [x * w, y * w, z * w])
    }

  const rig = JSON.parse(readFileSync(join(data, 'rigs/default.mhskel'), 'utf8'))
  const raw = (bone, end = 'head') => {
    const ids = rig.joints[rig.bones[bone][end]]
    return mul(ids.reduce((s, i) => add(s, v[i]), [0, 0, 0]), 1 / ids.length)
  }
  const hip = raw('upperleg01.L')
  const scale = LEG / (len(sub(raw('lowerleg01.L'), hip)) + len(sub(raw('foot.L'), raw('lowerleg01.L'))))
  const place = (p) => [p[0] * scale, (p[1] - hip[1]) * scale, (p[2] - hip[2]) * scale]
  const joint = (bone, end) => place(raw(bone, end))
  const joints = Object.fromEntries(BONES.map((b) => [b, joint(b.startsWith('toe') ? b.replace('toe', 'toe2-1') : b)]))
  const tips = Object.fromEntries(['L', 'R'].flatMap((s) => [1, 2, 3, 4, 5].map((f) => [`finger${f}-3.${s}`, joint(`finger${f}-3.${s}`, 'tail')])))

  const weights = v.map(() => new Map())
  const { weights: table } = JSON.parse(readFileSync(join(data, 'rigs/default_weights.mhw'), 'utf8'))
  for (const [bone, list] of Object.entries(table)) {
    const b = BONES.indexOf(kept(bone))
    for (const [i, w] of list) weights[i].set(b, (weights[i].get(b) ?? 0) + w)
  }
  return { v: v.map(place), uv, groups, joints, tips, weights }
}

/** Triangles of a group with position, texture and bone weights at every corner; corners are shared. */
export function part({ v, uv, groups, weights }, group) {
  const verts = []
  const known = new Map()
  const corner = ([i, t]) => {
    const key = `${i}/${t}`
    if (!known.has(key)) {
      known.set(key, verts.length)
      verts.push({ p: v[i], uv: uv[t] ?? [0, 0], w: weights[i], weld: i })
    }
    return known.get(key)
  }
  const tris = groups[group].flatMap((f) => {
    const c = f.map(corner)
    return c.length === 4 ? [[c[0], c[1], c[2]], [c[0], c[2], c[3]]] : [c]
  })
  return { verts, tris }
}

/** Smooth normals; corners that only differ in their texture share one. */
export function normals({ verts, tris }) {
  const sum = new Map()
  const key = (i) => verts[i].weld ?? `v${i}`
  for (const t of tris) {
    const [a, b, c] = t.map((i) => verts[i].p)
    const n = cross(sub(b, a), sub(c, a))
    for (const i of t) sum.set(key(i), add(sum.get(key(i)) ?? [0, 0, 0], n))
  }
  verts.forEach((q, i) => (q.n = norm(sum.get(key(i)) ?? [0, 1, 0])))
}

/** Keeps what lies where `f` is positive; triangles across the border are cut along it. */
export function clip({ verts, tris }, f) {
  const d = verts.map((q) => f(q.p, q))
  const out = { verts: [], tris: [] }
  const kept = new Map()
  const keep = (i) => {
    if (!kept.has(i)) {
      kept.set(i, out.verts.length)
      out.verts.push({ ...verts[i] })
    }
    return kept.get(i)
  }
  const between = (i, j) => {
    if (i > j) [i, j] = [j, i]
    const key = `${i}|${j}`
    if (!kept.has(key)) {
      const t = d[i] / (d[i] - d[j])
      const [a, b] = [verts[i], verts[j]]
      const w = new Map()
      for (const [q, k] of [[a, 1 - t], [b, t]]) for (const [bone, x] of q.w) w.set(bone, (w.get(bone) ?? 0) + x * k)
      const mix = (x, y) => x.map((n, k) => n + (y[k] - n) * t)
      const [lo, hi] = [String(a.weld), String(b.weld)].sort()
      kept.set(key, out.verts.length)
      out.verts.push({ p: mix(a.p, b.p), uv: mix(a.uv, b.uv), w, weld: `${lo}~${hi}`, ...(a.n && { n: norm(mix(a.n, b.n)) }), edge: true })
    }
    return kept.get(key)
  }
  for (const t of tris) {
    const poly = []
    t.forEach((i, k) => {
      const j = t[(k + 1) % 3]
      if (d[i] > 0) poly.push(keep(i))
      if (d[i] > 0 !== d[j] > 0) poly.push(between(i, j))
    })
    for (let k = 2; k < poly.length; k++) out.tris.push([poly[0], poly[k - 1], poly[k]])
  }
  return out
}

export { add, cross, dot, len, mul, norm, sub }
