import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { e1rm, ema, estimateExpenditure, valueOn, weekChange, weekMean } from './trends'

describe('trend maths', () => {
  it('moves the trend 10% of the way toward each reading', () => {
    const t = ema([
      { date: '2026-11-02', value: 80 },
      { date: '2026-11-01', value: 81 },
      { date: '2026-11-03', value: 82 },
    ])
    expect(t.map((p) => p.date)).toEqual(['2026-11-01', '2026-11-02', '2026-11-03'])
    expect(t[0].value).toBe(81)
    expect(t[1].value).toBeCloseTo(80.9)
    expect(t[2].value).toBeCloseTo(81.01) // 80.9 + 0.1 × (82 − 80.9)
    expect(valueOn(t, '2026-11-05')).toBeCloseTo(t[2].value)
    expect(valueOn(t, '2026-10-30')).toBeNull()
  })

  it('compares two weeks only with at least 4 readings in each', () => {
    const days = Array.from({ length: 14 }, (_, i) => ({ date: addDays('2026-11-02', i), value: i < 7 ? 80 : 80.4 }))
    const end = '2026-11-15'
    expect(weekMean(days, end)).toEqual({ mean: expect.closeTo(80.4), readings: 7 })
    expect(weekChange(days, end)).toEqual({ kg: expect.closeTo(0.4), pct: expect.closeTo(0.5) })
    expect(weekChange(days.slice(3), end)).not.toBeNull()
    expect(weekChange(days.slice(4), end)).toBeNull()
    expect(weekChange(days, addDays(end, 4))).toBeNull()
    expect(weekMean([], end)).toEqual({ mean: null, readings: 0 })
  })

  it('estimates 1RM from sets of 10 reps or fewer', () => {
    expect(e1rm(100, 5)).toBeCloseTo(116.667, 2)
    expect(e1rm(72.5, 8)).toBeCloseTo(91.83, 2)
    expect(e1rm(60, 11)).toBeNull()
    expect(e1rm(0, 5)).toBeNull()
  })

  it('reproduces the expenditure example: 2,900 kcal a day and +0.4 kg in 14 days', () => {
    const end = '2026-11-28'
    const intake = new Map(Array.from({ length: 14 }, (_, i) => [addDays(end, -i), 2900]))
    const trend = [
      { date: addDays(end, -14), value: 80 },
      { date: end, value: 80.4 },
    ]
    const r = estimateExpenditure(intake, trend, end)
    expect(r?.kcal).toBeCloseTo(2680)
    expect(r?.loggedDays).toBe(14)
  })

  it('needs 80% of days logged before estimating expenditure', () => {
    const end = '2026-11-28'
    const intake = new Map(Array.from({ length: 10 }, (_, i) => [addDays(end, -i), 2900]))
    const trend = [
      { date: addDays(end, -14), value: 80 },
      { date: end, value: 80.4 },
    ]
    expect(estimateExpenditure(intake, trend, end)).toBeNull()
  })
})
