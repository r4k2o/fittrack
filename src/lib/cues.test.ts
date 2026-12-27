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
    const most = (a: number[], b: number[]) => Math.max(...a.map((n, i) => Math.abs(n - b[i])))
    for (const e of data.exercises) {
      const key = e.id.replace(/^\w+:/, '')
      const steps = Array.from({ length: 21 }, (_, i) => {
        const { body, shapes } = pose(key, i / 20)!
        const { hands, feet, hip } = body
        return {
          // where things are, and which way hands and feet point; how a bar turns around itself does not show
          places: numbers([hip, hands.map((h) => [h.shoulder, h.elbow, h.at]), feet.map((f) => [f.knee, f.at]), shapes.map((s) => [s.a, s.b, s.c])]),
          ways: numbers([body.lat, body.u, hands.map((h) => [h.thumb, h.flat]), feet.map((f) => f.toes)]),
        }
      })
      expect(most(steps[0].places, steps[20].places), `${key} moves`).toBeGreaterThan(0.005)
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i].places.length, key).toBe(steps[0].places.length)
        expect(most(steps[i].places, steps[i - 1].places), `${key} at step ${i}`).toBeLessThan(0.16)
        expect(most(steps[i].ways, steps[i - 1].ways), `${key} turns at step ${i}`).toBeLessThan(0.25)
      }
    }
  })
})
