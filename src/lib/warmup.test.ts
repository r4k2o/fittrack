import { describe, expect, it } from 'vitest'
import { alreadyWarm, nextWarmup, setupOf, suggestWarmups, warmupKg, workSets, type WarmupContext, type WarmupExercise } from './warmup'

const ex = (o: Partial<WarmupExercise> = {}): WarmupExercise => ({ id: 'x', equipment: 'barbell', pattern: 'hpush', compound: true, ...o })
const at = (o: Partial<WarmupContext> = {}): WarmupContext => ({ sets: 2, range: [6, 10], workKg: 75, warm: false, ...o })
/** Suggested sets as "kg×reps" for the working weight. */
const plan = (e: WarmupExercise, c: Partial<WarmupContext> = {}) => {
  const ctx = at(c)
  return suggestWarmups(e, ctx).map((s) => `${warmupKg(s, ctx.workKg, e)}×${s.reps}`)
}

describe('suggested warm-up sets', () => {
  it('get heavier towards the working weight, in steps the gym has', () => {
    expect(plan(ex())).toEqual(['37.5×8', '60×4'])
    expect(plan(ex({ pattern: 'squat' }), { sets: 3, workKg: 100 })).toEqual(['40×8', '60×5', '80×3'])
  })

  it('are fewer for easier exercises and never more than the hard sets', () => {
    expect(plan(ex({ pattern: 'squat' }), { sets: 2, workKg: 100 })).toHaveLength(2)
    expect(plan(ex({ pattern: 'squat' }), { sets: 1, workKg: 100 })).toEqual(['70×6'])
    expect(plan(ex({ equipment: 'machine' }), { workKg: 50 })).toEqual(['35×6'])
    expect(plan(ex({ equipment: 'machine', pattern: 'squat' }), { workKg: 150 })).toHaveLength(2)
    expect(plan(ex({ equipment: 'dumbbell', pattern: 'isolation', compound: false }), { workKg: 14 })).toEqual(['8×6'])
  })

  it('are left out where the muscle is warm, but not before a heavy barbell lift', () => {
    expect(plan(ex({ equipment: 'cable' }), { warm: true })).toEqual([])
    expect(plan(ex({ equipment: 'dumbbell', pattern: 'isolation', compound: false }), { warm: true, workKg: 14 })).toEqual([])
    expect(plan(ex(), { warm: true })).toEqual(['52.5×6'])
  })

  it('leave out steps a light weight has no room for', () => {
    // the empty bar is the lightest there is
    expect(plan(ex(), { workKg: 30 })).toEqual(['20×8', '22.5×4'])
    expect(plan(ex(), { workKg: 22.5 })).toEqual(['20×8'])
    expect(plan(ex(), { workKg: 20 })).toEqual([])
    expect(plan(ex({ equipment: 'cable' }), { workKg: 2.5 })).toEqual([])
  })

  it('are none for holds, bands and the bare body, and without the extra weight for dips with some', () => {
    expect(plan(ex({ unit: 'seconds', equipment: 'bodyweight' }), { workKg: 0 })).toEqual([])
    expect(plan(ex({ equipment: 'band' }), { workKg: 0 })).toEqual([])
    expect(plan(ex({ equipment: 'bodyweight' }), { workKg: 0 })).toEqual([])
    expect(plan(ex({ equipment: 'bodyweight' }), { workKg: 10 })).toEqual(['0×5'])
  })

  it('mean more help on the assisted pull-up machine', () => {
    expect(plan(ex({ id: 'ft:assisted_pull_up_machine', equipment: 'machine', pattern: 'vpull' }), { workKg: 25 })).toEqual(['35×6'])
  })

  it('wait for the weight the first time, and follow it', () => {
    const e = ex()
    const sets = suggestWarmups(e, at({ workKg: null }))
    expect(sets.map((s) => warmupKg(s, null, e))).toEqual([null, null])
    expect(sets.map((s) => warmupKg(s, 60, e))).toEqual([30, 47.5])
  })
})

describe('a muscle that is already warm', () => {
  it('worked in an earlier exercise, as its target or helping', () => {
    const bench = { primary: ['chest' as const], secondary: ['shoulders' as const, 'triceps' as const] }
    expect(alreadyWarm({ primary: ['shoulders'] }, [bench])).toBe(true)
    expect(alreadyWarm({ primary: ['lats'] }, [bench])).toBe(false)
    expect(alreadyWarm({ primary: ['chest'] }, [])).toBe(false)
  })
})

describe('warm-up sets the user set', () => {
  it('stay as typed at the same weight and move along when it rises', () => {
    const mine = { kg: 41, of: 75, reps: 10 }
    expect(warmupKg(mine, 75, ex())).toBe(41)
    expect(warmupKg(mine, 80, ex())).toBe(42.5)
    expect(warmupKg({ kg: 0, of: null }, 80, ex({ equipment: 'bodyweight' }))).toBe(0)
  })

  it('continue the way up when one is added', () => {
    const first = nextWarmup(ex(), [], 75, 8)
    const second = nextWarmup(ex(), [first], 75, 8)
    const third = nextWarmup(ex(), [first, second], 75, 8)
    expect([first, second, third].map((s) => `${warmupKg(s, 75, ex())}×${s.reps}`)).toEqual(['37.5×8', '55×4', '67.5×2'])
    expect(nextWarmup(ex({ equipment: 'bodyweight' }), [], 0, 12)).toEqual({ kg: 0, of: null, reps: 6 })
  })

  it('change the number of hard sets only until the plan changes', () => {
    const one = setupOf([{ kg: 40, of: 75, reps: 8 }], 1, 2)
    expect(workSets(one, 2)).toBe(1)
    expect(workSets(one, 3)).toBe(3)
    expect(workSets(setupOf([], 2, 2), 2)).toBe(2)
    expect(workSets(null, undefined)).toBeUndefined()
    expect(setupOf([], 3, null)).toEqual({ warmups: [] })
  })
})
