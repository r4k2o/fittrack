import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { catalogue, dishId } from '../lib/dishes'
import { addDays, localDay } from '../lib/dates'
import { applyRestore, exportBackup, readBackup } from './backup'
import { deleteEntries, logDish, logQuickAdd } from './diary'
import { choose, cooked, eatPortion, ideasForToday, kitchenCounts, menuNow, setBought, setFrozen, setPortions, setStaple, shoppingNow, unchoose } from './menu'
import { allDishes, deleteRecipe, getRecipe, recipeFoods, saveRecipe, setFavorite } from './recipes'
import { getSetting, setSetting } from './settings'

const today = localDay()
const chili = catalogue().get(dishId('Chili sin Carne'))!
const pizza = catalogue().get(dishId('Naan-Pizza'))!

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('from choosing to eating', () => {
  it('chooses a dish once, cooks it, and counts down as it is eaten', async () => {
    await choose([chili, pizza])
    await choose([chili])
    expect((await menuNow(today)).picks.map((p) => [p.recipe.name, p.left])).toEqual([['Chili sin Carne', 4], ['Naan-Pizza', 1]])

    const undo = await cooked(chili, 4, { meal: 'dinner', date: today, portion: 1 })
    let now = await menuNow(today)
    expect(now.picks.map((p) => p.recipe.name)).toEqual(['Naan-Pizza'])
    expect(now.batches.map((b) => [b.recipe.name, b.left])).toEqual([['Chili sin Carne', 3]])
    expect(now.batches[0].until).toBe(addDays(today, chili.keepDays!))

    const entry = await eatPortion(chili, 1, 'lunch', addDays(today, 1))
    expect((await menuNow(today)).batches[0].left).toBe(2)
    await deleteEntries([entry.id])
    expect((await menuNow(today)).batches[0].left).toBe(3)

    await undo()
    now = await menuNow(today)
    expect(now.batches).toEqual([])
    expect(now.picks.map((p) => p.recipe.name).sort()).toEqual(['Chili sin Carne', 'Naan-Pizza'])
    expect(await db.diaryEntries.count()).toBe(0)
  })

  it('counts a cooked dish down when it was part of a photo', async () => {
    await cooked(chili, 4)
    const food = (await recipeFoods(true)).find((f) => f.name === chili.name)!
    const size = food.servings[0].grams
    const bread = food.servings.length ? { ...food, id: 'brot', name: 'Brot' } : food
    await logDish('Chili mit Brot', [{ food, grams: size }, { food: bread, grams: 50 }], 'dinner', today)
    expect((await menuNow(today)).batches[0].left).toBe(3)
  })

  it('changes the portions still to come, whatever was eaten of it', async () => {
    await choose([chili])
    await eatPortion(chili, 1, 'lunch', today)
    const [pick] = (await menuNow(today)).picks
    expect(pick.left).toBe(3)
    await setPortions(pick, 5)
    expect((await menuNow(today)).picks[0].left).toBe(5)
  })

  it('freezes and thaws', async () => {
    await cooked(chili, 4)
    const { id } = (await menuNow(today)).batches[0]
    await setFrozen(id, true, today)
    expect((await menuNow(addDays(today, 60))).batches[0].until).toBeNull()
    await setFrozen(id, false, addDays(today, 60))
    expect((await menuNow(addDays(today, 60))).batches[0].until).toBe(addDays(today, 62))
  })

  it('lists a spoiled dish for two more days, then lets it go', async () => {
    await cooked(chili, 4)
    const last = addDays(today, chili.keepDays!)
    expect((await menuNow(addDays(last, 2))).batches).toHaveLength(1)
    expect((await menuNow(addDays(last, 3))).batches).toHaveLength(0)
  })
})

describe('ideas for today', () => {
  it('fill the empty meals from now on and start with what is cooked', async () => {
    await cooked(chili, 4)
    await logQuickAdd({ kcal: 500, name: 'Auswärts' }, 'lunch', today)
    const ideas = await ideasForToday(today, 'lunch')
    expect([...ideas.keys()]).toEqual(['dinner', 'snacks'])
    expect(ideas.get('dinner')![0]).toMatchObject({ from: 'cooked', recipe: { name: 'Chili sin Carne' } })
  })

  it('stop once the day is full', async () => {
    await db.nutritionTargets.add({ id: 't', effectiveFrom: '2020-01-01', kcal: 2000, proteinG: 120, carbsG: 200, fatG: 60, createdAt: '', updatedAt: '' } as never)
    await logQuickAdd({ kcal: 1950, name: 'Buffet' }, 'lunch', today)
    expect((await ideasForToday(today, 'lunch')).size).toBe(0)
  })

  it('leave out dishes that were turned down', async () => {
    await setSetting('hiddenDishes', [chili.id])
    expect((await allDishes()).some((r) => r.id === chili.id)).toBe(false)
  })
})

describe('shopping', () => {
  it('ticks off, and starts afresh when the dish is chosen again', async () => {
    await choose([pizza])
    const [line] = await shoppingNow(today)
    await setBought(line.foodId, true, today)
    expect((await shoppingNow(today)).find((l) => l.foodId === line.foodId)!.done).toBe(true)
    await setBought(line.foodId, false, today)
    expect((await shoppingNow(today)).find((l) => l.foodId === line.foodId)!.done).toBe(false)
    await setBought(line.foodId, true, today)
    await unchoose((await menuNow(today)).picks.map((p) => p.id))
    expect(await shoppingNow(today)).toEqual([])
    await choose([pizza])
    expect((await shoppingNow(today)).every((l) => !l.done)).toBe(true)
  })

  it('remembers what is always at home', async () => {
    await choose([pizza])
    const line = (await shoppingNow(today)).find((l) => l.aisle !== 'Vorrat')!
    const before = (await kitchenCounts(today)).toBuy
    await setStaple(line.foodId, true)
    expect((await kitchenCounts(today)).toBuy).toBe(before - 1)
  })
})

describe('dishes of the catalogue as recipes', () => {
  it('are found by search from the start and become the user’s own once used', async () => {
    expect(await recipeFoods()).toEqual([])
    expect((await recipeFoods(true)).some((f) => f.name === 'Naan-Pizza')).toBe(true)
    await setFavorite(pizza.id, true)
    expect((await recipeFoods()).map((f) => f.name)).toEqual(['Naan-Pizza'])
    expect((await allDishes()).filter((r) => r.id === pizza.id)).toHaveLength(1)
  })

  it('can be changed, and the original comes back', async () => {
    await saveRecipe({ ...pizza, cookedWeightG: null, name: 'Meine Pizza', servings: 2 })
    expect(await getRecipe(pizza.id)).toMatchObject({ name: 'Meine Pizza', servings: 2, kind: pizza.kind })
    await deleteRecipe(pizza.id)
    expect((await getRecipe(pizza.id))!.name).toBe('Naan-Pizza')
  })
})

describe('the backup', () => {
  it('brings the menu, the list and the dishes back', async () => {
    await choose([pizza])
    await cooked(chili, 4)
    await setStaple('list:x', true)
    const file = await exportBackup(false)
    await db.delete()
    await db.open()
    const read = await readBackup(file)
    if (!read.ok) throw new Error('not readable')
    await applyRestore(read.content, 'replace')
    const now = await menuNow(today)
    expect(now.picks.map((p) => p.recipe.name)).toEqual(['Naan-Pizza'])
    expect(now.batches[0]).toMatchObject({ left: 4, keepDays: chili.keepDays })
    expect((await db.recipes.get(chili.id))!.steps).toEqual(chili.steps)
    expect(await getSetting('staples')).toEqual({ 'list:x': true })
  })
})
