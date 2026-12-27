import { readFileSync } from 'node:fs'
import { unzlibSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import data from '../data/exercises.json'
import { pose, type Vec } from './poses.js'
import { skeleton, type Rest } from './skeleton'
import { cross, len, sub } from './vec.js'

const bytes = unzlibSync(readFileSync('src/figure/assets/body.bin'))
const head = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true)
const rest = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + head))) as Rest
const solve = skeleton(rest)

/** Where a point of the body at rest ends up when `bone` carries it. */
const moved = (bones: Float32Array, bone: string, p: Vec = rest.joints[bone]): Vec => {
  const m = bones.subarray(rest.bones.indexOf(bone) * 12)
  return [0, 4, 8].map((r) => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + m[r + 3]) as Vec
}

describe('the athlete', () => {
  it('reaches what he holds, leans and stands on in every exercise', () => {
    const missed: string[] = []
    const check = (what: string, off: number, most: number) => {
      if (!(off <= most)) missed.push(`${what}: ${Math.round(off * 1000)} mm`)
    }
    for (const e of data.exercises) {
      const id = e.id.replace(/^\w+:/, '')
      for (const k of [null, 0, 0.5, 1]) {
        const { body } = pose(id, k)!
        const bones = solve(body)
        expect(bones.every(Number.isFinite), id).toBe(true)
        for (const [i, s] of (['L', 'R'] as const).entries()) {
          const hand = body.hands[i]
          const foot = body.feet[i]
          const wrist = moved(bones, `wrist.${s}`)
          check(`${id} ${k} foot ${s}`, Math.abs(len(sub(moved(bones, `foot.${s}`), foot.at)) - rest.sole - 0.0075), 0.012)
          if (hand.flat) check(`${id} ${k} palm ${s}`, Math.abs(len(sub(wrist, hand.at)) - 0.062), 0.03)
          if (!hand.holds) continue
          check(`${id} ${k} grip ${s}`, Math.abs(len(sub(wrist, hand.at)) - 0.093), 0.03)
          // the fingers lie around the bar
          for (const f of [2, 3, 4, 5]) check(`${id} ${k} finger ${f} ${s}`, len(cross(sub(moved(bones, `finger${f}-3.${s}`, rest.tips[`finger${f}-3.${s}`]), hand.at), hand.thumb)), 0.06)
        }
      }
    }
    expect(missed).toEqual([])
  })
})
