import { beforeEach, describe, expect, it } from 'vitest'
import { db, newRow, type Recipe } from '../db'
import { BASE_LIST_NAME } from '../lib/baseFoods'
import { importFoodList, removeFoodList, renameListFoods, seedBaseFoods } from './foods'
import { getSetting, setSetting } from './settings'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('built-in food database', () => {
  it('is put in once, searchable by source "list", and not trusted to be flagged', async () => {
    await seedBaseFoods()
    const n = await db.foods.where('source').equals('list').count()
    expect(n).toBeGreaterThan(300)
    expect(await getSetting('foodList')).toMatchObject({ name: BASE_LIST_NAME, count: n })
    const beer = (await db.foods.toArray()).find((f) => f.name === 'Bier')
    expect(beer?.flagged).toBe(false)

    // a second start changes nothing, and keeps what the person used
    const egg = (await db.foods.toArray()).find((f) => f.name === 'Ei')!
    await db.foods.update(egg.id, { lastUsedAt: '2026-11-01T00:00:00.000Z', lastPortionG: 120 })
    await seedBaseFoods()
    expect(await db.foods.where('source').equals('list').count()).toBe(n)
    expect((await db.foods.get(egg.id))?.lastPortionG).toBe(120)
  })

  it('keeps a version bump from losing recent use, and never replaces an imported list', async () => {
    await seedBaseFoods()
    const egg = (await db.foods.toArray()).find((f) => f.name === 'Ei')!
    await db.foods.update(egg.id, { lastUsedAt: '2026-11-02T00:00:00.000Z', lastPortionG: 90 })
    await setSetting('baseFoodsVersion', 0)
    await seedBaseFoods()
    expect((await db.foods.get(egg.id))?.lastPortionG).toBe(90)

    await importFoodList([{ key: 'x1', name: 'Mein Brot', per100: { kcal: 250, protein: 8, carbs: 48, fat: 2 } }], 'BLS')
    await setSetting('baseFoodsVersion', 0)
    await seedBaseFoods()
    // the own list, and the egg eaten before
    expect((await db.foods.where('source').equals('list').toArray()).map((f) => f.name).sort()).toEqual(['Ei', 'Mein Brot'])
    expect((await getSetting('foodList'))?.name).toBe('BLS')
  })

  it('takes the place of an imported Bundeslebensmittelschlüssel, but keeps what was eaten or cooked with', async () => {
    const per100 = { kcal: 158, protein: 5.8, carbs: 30.9, fat: 0.9 }
    const pasta = ['E401032', 'E401132', 'E401232', 'E402032', 'D510000'].map((key, i) => ({ key, name: `Teigwaren eifrei, Sorte ${i}`, per100 }))
    await importFoodList(pasta, 'BLS_4_0')
    await db.foods.update('list:E401032', { lastUsedAt: '2026-12-01T00:00:00.000Z', lastPortionG: 220 })
    await db.recipes.add(newRow<Recipe>({ name: 'Auflauf', ingredients: [{ foodId: 'list:E402032', grams: 500 }], servings: 4 }))
    await setSetting('baseFoodsVersion', 2)

    await seedBaseFoods()
    const list = await db.foods.where('source').equals('list').toArray()
    expect(list.filter((f) => !f.id.startsWith('list:base-')).map((f) => f.id).sort()).toEqual(['list:E401032', 'list:E402032'])
    expect((await db.foods.get('list:E401032'))?.lastPortionG).toBe(220)
    expect(list.length).toBeGreaterThan(700)
    expect((await getSetting('foodList'))?.name).toBe(BASE_LIST_NAME)
  })

  it('gives a list imported earlier everyday names once, and keeps ids and use', async () => {
    const per100 = { kcal: 146, protein: 5.4, carbs: 28.7, fat: 0.7 }
    await importFoodList([{ key: 'E401032', name: 'Teigwaren eifrei, gekocht', per100 }, { key: 'x', name: 'Reis gekocht', per100 }], 'BLS')
    // as earlier versions left it
    const { everydayNames, ...meta } = (await getSetting('foodList'))!
    expect(everydayNames).toBe(true)
    await setSetting('foodList', meta)
    await db.foods.update('list:E401032', { lastUsedAt: '2026-12-01T00:00:00.000Z', lastPortionG: 220 })
    const rice = await db.foods.get('list:x')

    await renameListFoods()
    expect(await db.foods.get('list:E401032')).toMatchObject({ name: 'Nudeln eifrei, gekocht', lastPortionG: 220, per100 })
    expect(await db.foods.get('list:x')).toEqual(rice)
    expect((await getSetting('foodList'))?.everydayNames).toBe(true)

    // a food of the user's own keeps its name
    await db.foods.update('list:x', { source: 'custom', name: 'Meine Teigwaren' })
    await setSetting('foodList', meta)
    await renameListFoods()
    expect((await db.foods.get('list:x'))?.name).toBe('Meine Teigwaren')
  })

  it('can be removed and loaded again', async () => {
    await seedBaseFoods()
    await removeFoodList()
    expect(await db.foods.where('source').equals('list').count()).toBe(0)
    await seedBaseFoods() // version already current: stays removed
    expect(await db.foods.where('source').equals('list').count()).toBe(0)
    await setSetting('baseFoodsVersion', 0)
    await seedBaseFoods()
    expect(await db.foods.where('source').equals('list').count()).toBeGreaterThan(300)
  })
})
