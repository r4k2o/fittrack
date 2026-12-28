// One dish, for the shop and for the stove: how long it takes, what goes in for as many
// portions as wanted, and the steps. From here it is chosen, cooked ahead or logged.

import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db, type Meal, type Recipe } from '../../../db'
import { useToday, useWakeLock } from '../../../hooks'
import { isDish, pairOf, picOf } from '../../../lib/dishes'
import { fmtInt } from '../../../lib/format'
import { isGood, portionsText, type PickLeft } from '../../../lib/menu'
import { recipeAsFood, recipeTotals } from '../../../lib/recipes'
import { cookAmount, shopInfoOf } from '../../../lib/shopping'
import { mealForNow } from '../../../store/diary'
import { choose, cooked, menuNow, setPortions, unchoose } from '../../../store/menu'
import { getRecipe, ingredientFoods, keepRecipe, setFavorite } from '../../../store/recipes'
import { changeSetting } from '../../../store/settings'
import { IconCheck, IconClock, IconDots, IconEdit, IconHeart, IconHeartFill, IconPlus, IconPot, IconRepeat, IconX } from '../../../ui/icons'
import { Button, cx, EmptyState, Group, IconButton, ListRow, PopMenu, Screen, Sheet, Spinner, Stepper, StickyFooter, Toggle } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'
import { MealChoice } from '../MealChoice'
import { PortionSheet } from '../PortionSheet'
import { DishPhotoField } from '../RecipePicture'
import { goodUntil } from './words'

const Fact = ({ children }: { children: ReactNode }) => <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-fill px-3 text-subhead font-semibold">{children}</span>

export default function DishPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const data = useLiveQuery(async () => {
    const recipe = await getRecipe(id)
    if (!recipe) return null
    const [foods, now] = await Promise.all([ingredientFoods([recipe]), menuNow(today)])
    const pair = pairOf(id)
    const partner = pair && (await getRecipe(pair.recipeId))
    return { recipe, foods, pick: now.picks.find((p) => p.recipeId === id), batches: now.batches.filter((b) => b.recipeId === id), partner: partner ? { recipe: partner, tip: pair.tip, chosen: now.picks.some((p) => p.recipeId === partner.id) } : null }
  }, [id, today])
  /** Portions to cook, until the dish is chosen: then the choice says how many. */
  const [wanted, setWanted] = useState<number | null>(null)
  const [menuAt, setMenuAt] = useState<DOMRect | null>(null)
  const closeMenu = useCallback(() => setMenuAt(null), [])
  const [eating, setEating] = useState(false)
  const [cooking, setCooking] = useState(false)
  useWakeLock(true)

  if (data === null)
    return (
      <Screen back title="Gericht">
        <EmptyState title="Gericht nicht gefunden">Vielleicht wurde es gelöscht.</EmptyState>
      </Screen>
    )
  if (!data)
    return (
      <Screen back title="Gericht">
        <div className="flex justify-center py-16 text-ink-2">
          <Spinner />
        </div>
      </Screen>
    )
  const { recipe, foods, pick, batches, partner } = data
  const portions = pick ? Math.max(1, Math.round(pick.left)) : (wanted ?? recipe.servings)
  const factor = portions / Math.max(1, recipe.servings)
  const { perServing: per } = recipeTotals(recipe, foods)
  const start = Number(params.get('n')) || undefined
  const meal = (params.get('meal') as Meal | null) ?? mealForNow()
  const good = batches.filter((b) => isGood(b, today))
  const keeps = [recipe.keepDays ? `hält ${recipe.keepDays} Tage` : '', recipe.freezes ? 'einfrierbar' : ''].filter(Boolean).join(', ')

  const change = async (n: number) => {
    haptic()
    if (pick) await setPortions(pick as PickLeft, n)
    else setWanted(n)
  }
  const toggleChosen = async () => {
    haptic()
    if (pick) await unchoose([pick.id])
    else await choose([recipe], portions)
  }
  const hide = async () => {
    closeMenu()
    await changeSetting('hiddenDishes', (l) => (l.includes(id) ? l : [...l, id]))
    if (pick) await unchoose([pick.id])
    toast({ message: `${recipe.name} ausgeblendet`, action: { label: 'Rückgängig', onClick: () => void changeSetting('hiddenDishes', (l) => l.filter((x) => x !== id)) } })
    navigate(-1)
  }

  return (
    <Screen
      back
      title={recipe.name}
      large={false}
      bottomPad={false}
      className="pb-[calc(env(safe-area-inset-bottom)+7rem)]"
      actions={
        <>
          <IconButton
            label={recipe.favorite ? 'Kein Favorit mehr' : 'Als Favorit merken'}
            className={cx(recipe.favorite && 'text-[var(--food-ink)]')}
            onClick={() => {
              haptic()
              void setFavorite(id, !recipe.favorite)
            }}
          >
            {recipe.favorite ? <IconHeartFill size={22} /> : <IconHeart size={22} />}
          </IconButton>
          <IconButton label="Optionen" onClick={(e) => setMenuAt(e.currentTarget.getBoundingClientRect())}>
            <IconDots size={20} />
          </IconButton>
        </>
      }
    >
      <DishPhotoField
        picture={recipe.picture}
        name={recipe.name}
        pic={picOf(id)}
        onChange={(picture) => void keepRecipe(id).then(() => db.recipes.update(id, { picture, updatedAt: new Date().toISOString() }))}
      />
      <h1 className="mt-4 px-1 text-title1">{recipe.name}</h1>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {recipe.minutes ? (
          <Fact>
            <IconClock size={16} /> {recipe.minutes} Min
          </Fact>
        ) : null}
        {recipe.tool && <Fact>{recipe.tool}</Fact>}
        {keeps && <Fact>{keeps}</Fact>}
      </div>

      <div className="card mt-4 grid grid-cols-4 gap-2 p-4 text-center">
        {[
          { label: 'kcal', v: fmtInt(per.kcal) },
          { label: 'Eiweiß', v: `${fmtInt(per.protein)} g` },
          { label: 'Kohlenh.', v: `${fmtInt(per.carbs)} g` },
          { label: 'Fett', v: `${fmtInt(per.fat)} g` },
        ].map((x) => (
          <div key={x.label} className="min-w-0">
            <p className="text-headline tabular-nums">{x.v}</p>
            <p className="truncate text-footnote text-ink-2">{x.label}</p>
          </div>
        ))}
      </div>

      {batches.length > 0 && (
        <Group className="mt-3">
          {batches.map((b) => (
            <ListRow key={b.id} icon={<IconPot size={20} />} title={`Noch ${portionsText(b.left)} vorgekocht`} subtitle={b.frozen ? 'eingefroren' : b.until ? goodUntil(b.until, today) : undefined} />
          ))}
        </Group>
      )}

      <section className="mt-6">
        <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
          <h2 className="text-title3">Zutaten für</h2>
          <Stepper value={portions} min={1} onChange={(n) => void change(n)} format={(n) => portionsText(n)} />
        </div>
        <Group>
          {recipe.ingredients.map((i, n) => {
            const food = foods.get(i.foodId)
            const info = food && shopInfoOf(food)
            return (
              <div key={`${i.foodId}-${n}`} className="flex min-h-12 items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1 text-base">{info ? info.label : 'Fehlendes Lebensmittel'}</span>
                <span className="shrink-0 text-base tabular-nums text-ink-2">{cookAmount(i.grams * factor, info?.pack)}</span>
              </div>
            )
          })}
          {recipe.spice && <p className="px-4 py-3 text-subhead text-ink-2">Dazu: {recipe.spice}</p>}
        </Group>
        <Button block variant="secondary" className="mt-2" aria-pressed={!!pick} onClick={() => void toggleChosen()}>
          {pick ? <IconCheck size={18} /> : <IconPlus size={18} />} {pick ? 'Ausgesucht, steht auf der Einkaufsliste' : 'Für die nächsten Tage aussuchen'}
        </Button>
      </section>

      {!!recipe.steps?.length && (
        <section className="mt-6">
          <h2 className="mb-2.5 px-1 text-title3">Zubereitung</h2>
          <ol className="card space-y-4 p-4">
            {recipe.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-fill text-subhead font-semibold tabular-nums">{i + 1}</span>
                <p className="min-w-0 flex-1 pt-0.5 text-base leading-snug">{s}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {partner && (
        <section className="mt-6">
          <h2 className="mb-2.5 px-1 text-title3">Passt gut dazu</h2>
          <div className="card p-4">
            <button type="button" className="press block w-full text-left" onClick={() => navigate(`/food/dish/${partner.recipe.id}`)}>
              <span className="block text-headline">{partner.recipe.name}</span>
              <span className="mt-0.5 block text-subhead text-ink-2">{partner.tip}</span>
            </button>
            <Button
              size="sm"
              variant="secondary"
              className="mt-3"
              disabled={partner.chosen}
              onClick={() => {
                haptic()
                void choose([partner.recipe])
              }}
            >
              {partner.chosen ? 'Schon ausgesucht' : 'Gleich mit aussuchen'}
            </Button>
          </div>
        </section>
      )}

      <StickyFooter>
        {(recipe.servings > 1 || portions > 1) && (
          <Button size="lg" variant="secondary" className="flex-1 !bg-surface shadow-float" onClick={() => setCooking(true)}>
            <IconPot size={20} /> Gekocht
          </Button>
        )}
        <Button size="lg" className="flex-1" onClick={() => setEating(true)}>
          Eintragen
        </Button>
      </StickyFooter>

      {menuAt && (
        <PopMenu at={menuAt} label="Optionen" onClose={closeMenu}>
          <button type="button" role="menuitem" className="press-row flex min-h-12 w-full items-center gap-3 px-4 text-left" onClick={() => navigate(`/food/recipe/${id}`)}>
            <IconEdit size={18} className="text-ink-2" /> Bearbeiten
          </button>
          {isDish(id) && (
            <button type="button" role="menuitem" className="press-row flex min-h-12 w-full items-center gap-3 border-t border-line px-4 text-left" onClick={() => void hide()}>
              <IconX size={18} className="text-ink-2" /> Nicht mehr vorschlagen
            </button>
          )}
        </PopMenu>
      )}

      <PortionSheet
        open={eating}
        food={eating ? recipeAsFood(recipe, foods) : null}
        date={today}
        meal={meal}
        source="recipe"
        portion={start ?? (good.length ? Math.min(1, good[0].left) : undefined)}
        onClose={() => setEating(false)}
        onDone={() => navigate('/food')}
      />
      <CookedSheet open={cooking} recipe={recipe} portions={portions} meal={meal} today={today} onClose={() => setCooking(false)} />
    </Screen>
  )
}

function CookedSheet({ open, recipe, portions, meal: suggested, today, onClose }: { open: boolean; recipe: Recipe; portions: number; meal: Meal; today: string; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Gekocht">
      {open && <CookedForm recipe={recipe} portions={portions} meal={suggested} today={today} onClose={onClose} />}
    </Sheet>
  )
}

function CookedForm({ recipe, portions, meal: suggested, today, onClose }: { recipe: Recipe; portions: number; meal: Meal; today: string; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [n, setN] = useState(portions)
  const [eat, setEat] = useState(true)
  const [meal, setMeal] = useState(suggested)
  const [busy, setBusy] = useState(false)
  const rest = n - (eat ? 1 : 0)
  const done = async () => {
    setBusy(true)
    try {
      const undo = await cooked(recipe, n, eat ? { meal, date: today, portion: 1 } : undefined)
      haptic('success')
      toast({ message: rest > 0 ? `${recipe.name}: noch ${portionsText(rest)} da` : `${recipe.name} eingetragen`, action: { label: 'Rückgängig', onClick: () => void undo() } })
      onClose()
      navigate('/food')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 px-1">
        <p className="text-base">Wie viele Portionen?</p>
        <Stepper value={n} min={1} onChange={(v) => setN(Math.max(1, Math.round(v)))} />
      </div>
      <Group>
        <Toggle label="Eine Portion esse ich gleich" checked={eat} onChange={setEat} />
      </Group>
      {eat && <MealChoice value={meal} onChange={setMeal} />}
      <p className="flex items-start gap-2 px-1 text-subhead text-ink-2">
        <IconRepeat size={16} className="mt-0.5 shrink-0" />
        {rest > 0 ? `${portionsText(rest)} ${rest === 1 ? 'bleibt' : 'bleiben'} übrig und ${rest === 1 ? 'wird' : 'werden'} dir bei den nächsten Mahlzeiten zuerst vorgeschlagen.` : 'Es bleibt nichts übrig.'}
      </p>
      <Button block size="lg" disabled={busy} onClick={() => void done()}>
        {busy ? <Spinner className="size-5" /> : 'Fertig'}
      </Button>
    </div>
  )
}
