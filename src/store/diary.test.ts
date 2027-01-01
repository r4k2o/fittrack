import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { applyRestore, exportBackup, exportCsv, readBackup } from './backup'
import { copyEntries, daysWithEntries, deleteEntries, logDish, logQuickAdd, mealsBefore, restoreEntries, updateDish } from './diary'
import { saveFood } from './foods'
import { logMealTemplate, saveMealTemplate } from './recipes'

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

describe('a dish from a photo', () => {
  const add = (name: string, kcal: number) => saveFood({ name, source: 'custom', per100: { kcal, protein: 10, carbs: 10, fat: 2 } })
  const day = '2026-12-20'
  const dish = async () => logDish('Reis mit Tofu', [{ food: await add('Reis', 125), grams: 200 }, { food: await add('Tofu', 120), grams: 100 }], 'lunch', day)

  it('is one entry that knows its ingredients, and they come up in the search again', async () => {
    const e = await dish()
    expect(await db.diaryEntries.count()).toBe(1)
    expect(e).toMatchObject({ name: 'Reis mit Tofu', source: 'photo', grams: 300, macros: { kcal: 370, protein: 30 }, parts: [{ name: 'Reis', grams: 200 }, { name: 'Tofu', grams: 100 }] })
    expect((await db.foods.toArray()).every((f) => f.lastUsedAt && f.lastPortionG)).toBe(true)
  })

  it('is logged as the food itself when there is only one', async () => {
    const e = await logDish('Ein Apfel', [{ food: await add('Apfel', 52), grams: 180 }], 'snacks', day)
    expect(e).toMatchObject({ name: 'Apfel', grams: 180, source: 'photo' })
    expect(e.parts).toBeUndefined()
  })

  it('changes with what was eaten of it and with its ingredients', async () => {
    const e = await dish()
    await updateDish(e, { name: 'Reis', parts: e.parts!.slice(0, 1), share: 0.5, meal: 'dinner' })
    expect(await db.diaryEntries.get(e.id)).toMatchObject({ name: 'Reis', meal: 'dinner', share: 0.5, grams: 100, macros: { kcal: 125 } })
  })

  it('stays a dish when it is copied, saved as a meal, undone and backed up', async () => {
    const e = await dish()
    await updateDish(e, { name: e.name, parts: e.parts!, share: 0.75, meal: e.meal })
    const now = (await db.diaryEntries.get(e.id))!
    const same = { name: 'Reis mit Tofu', share: 0.75, parts: e.parts, macros: now.macros }
    const [copy] = await copyEntries([now], '2026-12-21')
    expect(copy).toMatchObject({ ...same, date: '2026-12-21' })
    const [logged] = await logMealTemplate(await saveMealTemplate('Mittag', [now]), 'dinner', '2026-12-22')
    expect(logged).toMatchObject(same)
    await restoreEntries(await deleteEntries([e.id]))
    expect(await db.diaryEntries.get(e.id)).toEqual(now)

    const read = await readBackup(await exportBackup(false))
    if (!read.ok) throw new Error(read.errors.join())
    await db.diaryEntries.clear()
    await applyRestore(read.content, 'replace')
    expect(await db.diaryEntries.get(e.id)).toEqual(now)
  })

  it('gives one line per ingredient in the CSV file, with the sums of the dish', async () => {
    const e = await dish()
    await updateDish(e, { name: e.name, parts: e.parts!, share: 0.5, meal: e.meal })
    await logQuickAdd({ kcal: 100, name: 'Keks' }, 'snacks', '2026-12-21')
    const csv = await (await exportCsv())[0].text()
    const rows = csv.trim().split('\r\n').slice(1).map((r) => r.split(','))
    expect(rows.map((r) => [r[2], r[4], r[5], r.at(-1)])).toEqual([['Reis', '100', '125', 'Reis mit Tofu'], ['Tofu', '50', '60', 'Reis mit Tofu'], ['Keks', '', '100', '']])
  })
})
