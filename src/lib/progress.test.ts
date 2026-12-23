import { describe, expect, it } from 'vitest'
import type { SetLog } from '../db'
import { adherenceByWeek, isOnTarget, kcalDays, targetLookup, weeklySets } from './progress'

describe('progress maths', () => {
  it('counts weekly hard sets per group from work sets only', () => {
    const ex = new Map([['bench', { primary: ['chest' as const], secondary: ['triceps' as const, 'shoulders' as const] }]])
    const sets = [
      { exerciseId: 'bench', date: '2026-11-16', kind: 'work' as const },
      { exerciseId: 'bench', date: '2026-11-18', kind: 'work' as const },
      { exerciseId: 'bench', date: '2026-11-18', kind: 'warmup' as SetLog['kind'] },
    ]
    const v = weeklySets(sets, ex).get('2026-11-16')!
    expect(v.chest).toBe(2)
    expect(v.triceps).toBe(1)
  })

  it('judges adherence by calories within 10% and protein at 90%', () => {
    const t = { kcal: 2500, proteinG: 160 }
    expect(isOnTarget({ date: 'x', kcal: 2300, protein: 150 }, t)).toBe(true)
    expect(isOnTarget({ date: 'x', kcal: 2200, protein: 170 }, t)).toBe(false)
    expect(isOnTarget({ date: 'x', kcal: 2500, protein: 140 }, t)).toBe(false)
    const lookup = targetLookup([
      { effectiveFrom: '2026-11-01', kcal: 2500, proteinG: 160 },
      { effectiveFrom: '2026-11-18', kcal: 3000, proteinG: 160 },
    ])
    expect(lookup('2026-11-17')?.kcal).toBe(2500)
    expect(lookup('2026-11-18')?.kcal).toBe(3000)
    expect(lookup('2026-10-31')).toBeNull()
    const weeks = adherenceByWeek(
      [
        { date: '2026-11-16', kcal: 2450, protein: 160 },
        { date: '2026-11-17', kcal: 1800, protein: 160 },
        { date: '2026-11-18', kcal: 2950, protein: 150 },
        { date: '2026-11-19', kcal: 0, protein: 0 },
      ],
      lookup,
    )
    expect(weeks).toEqual([{ week: '2026-11-16', logged: 3, onTarget: 2 }])
  })

  it('marks each day as reached, over, under, still open or without entries', () => {
    const day = (date: string, kcal: number) => ({ date, kcal, protein: 0 })
    const rows = kcalDays([day('2026-11-15', 2200), day('2026-11-16', 2800), day('2026-11-17', 2100), day('2026-11-19', 900)], () => ({ kcal: 2400 }), '2026-11-19', 6)
    expect(rows.map((r) => [r.date, r.kcal, r.status])).toEqual([
      ['2026-11-14', null, 'none'],
      ['2026-11-15', 2200, 'reached'],
      ['2026-11-16', 2800, 'over'],
      ['2026-11-17', 2100, 'under'],
      ['2026-11-18', null, 'none'],
      ['2026-11-19', 900, 'open'],
    ])
  })
})
