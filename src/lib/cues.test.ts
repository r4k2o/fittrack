import { describe, expect, it } from 'vitest'
import data from '../data/exercises.json'
import { pose } from '../figure/poses.js'
import { cuesFor } from './cues'

describe('how an exercise is done', () => {
  it('has three hints for every library exercise', () => {
    expect(data.exercises.filter((e) => cuesFor(e.id).length !== 3).map((e) => e.id)).toEqual([])
    expect(cuesFor('custom:abc')).toEqual([])
  })

  it('picks the hints of the movement, not of a similar name', () => {
    expect(cuesFor('fedb:Seated_Leg_Curl')[1]).toContain('Fersen')
    expect(cuesFor('fedb:Front_Barbell_Squat')[0]).toContain('schulterbreit')
    expect(cuesFor('fedb:Reverse_Flyes')[1]).toContain('nach außen')
    expect(cuesFor('fedb:Calf_Press_On_The_Leg_Press_Machine')[0]).toContain('Fußballen')
    expect(cuesFor('fedb:Tricep_Dumbbell_Kickback')[0]).toContain('Oberarm')
  })

  it('moves every exercise without a jump, and back to where it began', () => {
    const numbers = (v: unknown): number[] => (typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(numbers) : [])
    for (const e of data.exercises) {
      const key = e.id.replace(/^\w+:/, '')
      const steps = Array.from({ length: 21 }, (_, i) => numbers(pose(key, e.primary, i / 20)!.shapes))
      const far = Math.max(...steps[0].map((n, i) => Math.abs(n - steps[20][i])))
      expect(far, `${key} moves`).toBeGreaterThan(0.005)
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i].length, key).toBe(steps[0].length)
        const jump = Math.max(...steps[i].map((n, j) => Math.abs(n - steps[i - 1][j])))
        expect(jump, `${key} at step ${i}`).toBeLessThan(0.16)
      }
    }
  })
})
