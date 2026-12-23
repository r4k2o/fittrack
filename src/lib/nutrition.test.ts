import { describe, expect, it } from 'vitest'
import { activityFor, adjustTargets, calculateTargets, katchMcArdle, mifflinStJeor, type TargetInputs } from './nutrition'

const man: TargetInputs = {
  sex: 'male',
  ageYears: 25,
  heightCm: 180,
  weightKg: 80,
  bodyFatPct: null,
  useLeanMass: false,
  activityFactor: 1.55,
  goal: 'bulk',
}

describe('nutrition targets', () => {
  it('reproduces the worked example for a lean bulk', () => {
    const r = calculateTargets(man)
    expect(r.restingKcal).toBe(1805)
    expect(r.maintenanceKcal).toBe(2798)
    expect(r.kcal).toBe(3080)
    expect([r.proteinG, r.fatG, r.carbsG]).toEqual([160, 72, 448])
    expect(r.warnings).toEqual([])
  })

  it('reproduces the worked example for a cut', () => {
    const r = calculateTargets({ ...man, goal: 'cut' })
    expect(r.kcal).toBe(2240)
    expect([r.proteinG, r.fatG, r.carbsG]).toEqual([176, 56, 258])
  })

  it('uses −161 for women and Katch-McArdle when asked and a body-fat reading exists', () => {
    expect(mifflinStJeor('female', 60, 165, 30)).toBeCloseTo(10 * 60 + 6.25 * 165 - 150 - 161)
    expect(katchMcArdle(80, 15)).toBeCloseTo(370 + 21.6 * 68)
    const r = calculateTargets({ ...man, bodyFatPct: 15, useLeanMass: true })
    expect(r.method).toBe('katch')
    expect(r.restingKcal).toBe(Math.round(370 + 21.6 * 68))
    // without a reading the switch is ignored
    expect(calculateTargets({ ...man, useLeanMass: true }).method).toBe('mifflin')
  })

  it('keeps values set by hand and marks them', () => {
    const r = calculateTargets({ ...man, proteinPerKg: 2.4, kcalOverride: 3000 })
    expect(r.proteinG).toBe(192)
    expect(r.kcal).toBe(3000)
    expect(r.setByYou).toEqual({ goalAdjustPct: false, proteinPerKg: true, fatPerKg: false, kcal: true })
    expect(r.carbsG).toBe(Math.round((3000 - 4 * 192 - 9 * 72) / 4))
  })

  it('never sets fat below 0.5 g/kg', () => {
    expect(calculateTargets({ ...man, fatPerKg: 0.3 }).fatG).toBe(40)
  })

  it('offers no deficit under 18', () => {
    const r = calculateTargets({ ...man, ageYears: 17, goal: 'cut' })
    expect(r.goalAdjustPct).toBe(0)
    expect(r.kcal).toBe(2860) // resting 1845 × 1.55 = 2859.75: maintenance, rounded to 10
    expect(r.warnings.map((w) => w.code)).toContain('minorNoDeficit')
  })

  it('warns below the resting estimate and below 3 g/kg of carbohydrate', () => {
    const r = calculateTargets({ ...man, goal: 'cut', kcalOverride: 1700 })
    expect(r.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['belowResting', 'lowCarbs']))
  })

  it('does not return negative carbohydrate', () => {
    const r = calculateTargets({ ...man, kcalOverride: 900 })
    expect(r.carbsG).toBe(0)
    expect(r.warnings.map((w) => w.code)).toContain('macrosExceedKcal')
  })
})

describe('setting one value by hand', () => {
  const grams = (i: TargetInputs) => {
    const r = calculateTargets(i)
    return [r.kcal, r.proteinG, r.carbsG, r.fatG]
  }

  it('keeps the calories and lets carbohydrate follow protein and fat', () => {
    expect(grams(man)).toEqual([3080, 160, 448, 72])
    expect(grams(adjustTargets(man, 'protein', 200))).toEqual([3080, 200, 408, 72])
    expect(grams(adjustTargets(man, 'fat', 90))).toEqual([3080, 160, Math.round((3080 - 640 - 810) / 4), 90])
  })

  it('lets fat follow carbohydrate, to the gram', () => {
    for (const c of [440, 401, 355, 300]) {
      const [kcal, p, carbs, f] = grams(adjustTargets(man, 'carbs', c))
      expect([kcal, p, carbs]).toEqual([3080, 160, c])
      expect(Math.abs(4 * p + 4 * carbs + 9 * f - kcal)).toBeLessThanOrEqual(5)
    }
  })

  it('keeps protein and fat when the calories change', () => {
    expect(grams(adjustTargets(man, 'kcal', 2600))).toEqual([2600, 160, 328, 72])
  })

  it('takes from fat, then protein, when there is no room left, and never goes below the floors', () => {
    const lots = grams(adjustTargets(man, 'carbs', 540))
    expect(lots[2]).toBe(540)
    expect(lots[3]).toBe(40) // 0.5 g/kg
    expect(lots[1]).toBe(140)
    const low = grams(adjustTargets(man, 'kcal', 1100))
    expect(low[0]).toBe(1100)
    expect(low[1]).toBe(160)
    expect(low[3]).toBeLessThan(72)
    for (const [field, v] of [['protein', 9999], ['fat', 9999], ['carbs', 9999], ['kcal', 1], ['protein', 0], ['fat', 0], ['carbs', -5]] as const) {
      const [kcal, p, c, f] = grams(adjustTargets(man, field, v))
      expect(p).toBeGreaterThanOrEqual(80)
      expect(f).toBeGreaterThanOrEqual(40)
      expect(c).toBeGreaterThanOrEqual(0)
      expect(Math.abs(4 * p + 4 * c + 9 * f - kcal)).toBeLessThanOrEqual(7)
    }
  })

  it('leaves the other recommendations untouched, so they still follow weight and goal', () => {
    const i = adjustTargets(man, 'protein', 180)
    expect(i.kcalOverride).toBeUndefined()
    expect(i.fatPerKg).toBeUndefined()
    expect(calculateTargets(i).setByYou).toEqual({ goalAdjustPct: false, proteinPerKg: true, fatPerKg: false, kcal: false })
  })
})

describe('activity from everyday life and training', () => {
  it('adds the training to the day', () => {
    expect(activityFor(0, 0)).toBe(1.2)
    expect(activityFor(0, 3)).toBe(1.375)
    expect(activityFor(0, 5)).toBe(1.55)
    expect(activityFor(1, 3)).toBe(1.55)
    expect(activityFor(2, 0)).toBe(1.55)
    expect(activityFor(2, 6)).toBe(1.9)
  })
})
