import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { goalForecast, goalWeightError, roughly } from './goalweight'

const TODAY = '2026-12-21'
/** A trend that ends today at `end` and moved by `perWeek` for `days` days. */
const trend = (end: number, perWeek: number, days = 40) => Array.from({ length: days + 1 }, (_, i) => ({ date: addDays(TODAY, i - days), value: end - ((days - i) / 7) * perWeek }))
const cut = (o: Partial<Parameters<typeof goalForecast>[0]> = {}) => goalForecast({ goal: 'cut', since: '2026-01-01', startKg: 86, targetKg: 78, trend: trend(82, -0.5), plannedPct: -0.75, today: TODAY, ...o })

describe('goal weight', () => {
  it('is reached at the pace of the last four weeks', () => {
    const f = cut()!
    expect(f).toMatchObject({ status: 'dated', planned: false, date: addDays(TODAY, 56) })
    expect(f.leftKg).toBeCloseTo(4)
    expect(f.done).toBeCloseTo(0.5)
  })

  it('measures the way from the weight on the card, the pace from the trend', () => {
    const f = cut({ nowKg: 81.5 })!
    expect(f.leftKg).toBeCloseTo(3.5)
    expect(f.date).toBe(addDays(TODAY, 49))
  })

  it('takes the planned pace while there is too little data', () => {
    const f = cut({ trend: trend(82, -2, 5) })!
    expect(f.planned).toBe(true)
    expect(f.date).toBe(addDays(TODAY, Math.ceil(4 / ((0.0075 * 82) / 7))))
  })

  it('does not mistake the time before the goal, or days without a reading, for its pace', () => {
    // three weeks of gaining, then a cut that began a week ago
    expect(cut({ since: addDays(TODAY, -7), trend: trend(82, 0.4) })).toMatchObject({ status: 'dated', planned: true })
    const paused = trend(82, -0.5).map((p) => ({ ...p, date: addDays(p.date, -10) }))
    expect(cut({ trend: paused })).toMatchObject({ status: 'dated', date: addDays(TODAY, 56) })
  })

  it('has no date when the weight stands still, goes the wrong way or takes over a year', () => {
    expect(cut({ trend: trend(82, 0) })!.status).toBe('away')
    expect(cut({ trend: trend(82, 0.3) })!.status).toBe('away')
    expect(cut({ trend: trend(82, -0.06) })!.status).toBe('far')
  })

  it('works upwards for a bulk, and knows when it is done', () => {
    expect(goalForecast({ goal: 'bulk', since: '2026-01-01', startKg: 70, targetKg: 74, trend: trend(72, 0.25), plannedPct: 0.375, today: TODAY })).toMatchObject({ status: 'dated', date: addDays(TODAY, 56) })
    expect(cut({ trend: trend(77.9, -0.5) })).toMatchObject({ status: 'reached', done: 1 })
    expect(cut({ trend: [] })).toBeNull()
  })

  it('refuses the wrong direction and underweight', () => {
    const adult = { heightCm: 181, ageYears: 30 }
    expect(goalWeightError('cut', 85, 82, adult)).toMatch('unter 82 kg')
    expect(goalWeightError('cut', 58, 82, adult)).toMatch('untergewichtig')
    expect(goalWeightError('cut', 61, 82, adult)).toBeNull()
    expect(goalWeightError('bulk', 80, 82, adult)).toMatch('über 82 kg')
    expect(goalWeightError('bulk', 86, 82, adult)).toBeNull()
  })

  it('sets no lower weight under 18', () => {
    expect(goalWeightError('cut', 75, 82, { heightCm: 181, ageYears: 17 })).toMatch('Unter 18')
    expect(goalWeightError('bulk', 86, 82, { heightCm: 181, ageYears: 17 })).toBeNull()
  })

  it('is only named roughly', () => {
    expect(roughly(addDays(TODAY, 6), TODAY)).toBe('in etwa einer Woche')
    expect(roughly(addDays(TODAY, 20), TODAY)).toBe('in etwa 3 Wochen')
    expect(roughly('2027-02-14', TODAY)).toBe('etwa Mitte Februar')
    expect(roughly('2027-03-02', TODAY)).toBe('etwa Anfang März')
    expect(roughly('2027-12-20', TODAY)).toBe('etwa Mitte Dezember 2027')
  })
})
