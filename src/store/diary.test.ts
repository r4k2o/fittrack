import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { daysWithEntries, logQuickAdd, mealsBefore } from './diary'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('days with entries', () => {
  it('is empty for a new diary, as after the first start', async () => {
    expect([...(await daysWithEntries('2026-12-01', '2026-12-31'))]).toEqual([])
  })

  it('would notice the query Safari cannot run', async () => {
    await expect(db.diaryEntries.orderBy('date').uniqueKeys()).rejects.toThrow('Unable to open cursor')
  })

  it('counts every day once, both ends included', async () => {
    for (const [day, kcal] of [['2026-11-30', 100], ['2026-12-01', 200], ['2026-12-01', 300], ['2026-12-31', 400], ['2027-01-01', 500]] as const) await logQuickAdd({ kcal }, 'lunch', day)
    expect([...(await daysWithEntries('2026-12-01', '2026-12-31'))]).toEqual(['2026-12-01', '2026-12-31'])
  })
})

describe('the same meal as before', () => {
  it('comes from the latest day that had it, within a week', async () => {
    await logQuickAdd({ kcal: 1, name: 'alt' }, 'dinner', '2026-12-13')
    await logQuickAdd({ kcal: 2, name: 'Brot' }, 'breakfast', '2026-12-18')
    await logQuickAdd({ kcal: 3, name: 'Hafer' }, 'breakfast', '2026-12-20')
    await logQuickAdd({ kcal: 4, name: 'Skyr' }, 'breakfast', '2026-12-20')
    await logQuickAdd({ kcal: 5, name: 'Suppe' }, 'lunch', '2026-12-18')
    await logQuickAdd({ kcal: 6, name: 'heute' }, 'snacks', '2026-12-21')
    const before = await mealsBefore('2026-12-21')
    expect(before.get('breakfast')).toMatchObject({ date: '2026-12-20', entries: [{ name: 'Hafer' }, { name: 'Skyr' }] })
    expect(before.get('lunch')?.date).toBe('2026-12-18')
    expect(before.has('dinner')).toBe(false)
    expect(before.has('snacks')).toBe(false)
  })
})
