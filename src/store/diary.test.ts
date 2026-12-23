import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { daysWithEntries, logQuickAdd } from './diary'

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
