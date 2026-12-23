// Adding food in two steps: find it (search, scan, photo, speech, or the lists below),
// then choose the amount and the meal in the sheet, right before it is logged. The search
// covers everything: own foods, recipes, saved meals and, online, packaged products.

import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db, type Food, type Meal, type MealTemplate } from '../../db'
import { searchProducts } from '../../adapters/openFoodFacts'
import { aiConfig } from '../../adapters/vision'
import { useToday } from '../../hooks'
import { fmtAmount } from '../../lib/amount'
import { addDays, daysBetween, relativeDay } from '../../lib/dates'
import { fmt1, fmtInt } from '../../lib/format'
import { buildFoodIndex, matchesName, searchFoods, type Usage } from '../../lib/foodSearch'
import { mealForNow } from '../../store/diary'
import { recentFoods, saveFood, type NewFood } from '../../store/foods'
import { listMealTemplates, recipeFoods } from '../../store/recipes'
import { recipeIdOf } from '../../lib/recipes'
import { IconBarcode, IconBolt, IconCamera, IconEdit, IconFood, IconList, IconMic, IconPlus, IconSearch } from '../../ui/icons'
import { Button, EmptyState, IconButton, IconTile, Screen, SearchField, SectionTitle, Segmented, Spinner } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { setPendingPhoto } from './pendingPhoto'
import { PortionSheet } from './PortionSheet'
import { SavedMealSheet } from './SavedMealSheet'

type Tab = 'recent' | 'recipes'

/** The portion the sheet will suggest: last time's, else the first serving, else 100 g. */
function usualPortion(f: Food): { grams: number; label: string } {
  if (f.lastPortionG) return { grams: f.lastPortionG, label: `${fmt1(f.lastPortionG)} g` }
  const s = f.servings[0]
  if (s) return { grams: s.grams, label: /\d/.test(s.name) ? s.name : `${s.name} (${fmt1(s.grams)} g)` }
  return { grams: 100, label: '100 g' }
}

function Row({ title, subtitle, kcal, unit = 'kcal', onClick, aside }: { title: string; subtitle: string; kcal: number; unit?: string; onClick: () => void; aside?: ReactNode }) {
  return (
    <div className="flex items-center">
      <button type="button" onClick={onClick} className="press-row flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base">{title}</span>
          <span className="block truncate text-subhead text-ink-2">{subtitle}</span>
        </span>
        <span className="shrink-0 text-base tabular-nums text-ink-2">
          {fmtInt(kcal)} {unit}
        </span>
      </button>
      {aside}
    </div>
  )
}

const List = ({ children }: { children: ReactNode }) => <div className="card divide-y divide-line overflow-hidden">{children}</div>

export default function AddFood() {
  const navigate = useNavigate()
  const today = useToday()
  const [params] = useSearchParams()
  const date = params.get('d') ?? today
  // only a suggestion for the sheet; the last choice stays for the next food
  const [meal, setMeal] = useState<Meal>((params.get('meal') as Meal | null) ?? mealForNow())
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'recipes' ? 'recipes' : 'recent')
  const [picked, setPicked] = useState<Food | null>(null)
  const [template, setTemplate] = useState<MealTemplate | null>(null)
  const closeTemplate = useCallback(() => setTemplate(null), [])
  const closePicked = useCallback(() => setPicked(null), [])
  const back = `/food${date !== today ? `?d=${date}` : ''}`
  const qs = `meal=${meal}${date !== today ? `&d=${date}` : ''}`
  const go = (to: string) => navigate(to)
  const canPhoto = useLiveQuery(async () => !!(await aiConfig()), [])
  const photo = useRef<HTMLInputElement>(null)

  const foods = useLiveQuery(async () => [...(await db.foods.toArray()), ...(await recipeFoods())])
  const templates = useLiveQuery(() => listMealTemplates())
  const index = useMemo(() => (foods ? buildFoodIndex(foods) : null), [foods])
  const byId = useMemo(() => new Map((foods ?? []).map((f) => [f.id, f])), [foods])
  const usage = useLiveQuery(async () => {
    const map = new Map<string, Usage>()
    await db.foods.where('source').anyOf('off', 'custom').each((f) => map.set(f.id, { count: 0, own: true }))
    await db.diaryEntries
      .where('date')
      .between(addDays(today, -60), today, true, true)
      .each((e) => {
        const key = e.foodId ?? (e.recipeId ? `recipe:${e.recipeId}` : null)
        if (!key) return
        const u = map.get(key) ?? { count: 0 }
        u.count += 1
        const ago = daysBetween(e.date, today)
        if (u.daysAgo == null || ago < u.daysAgo) u.daysAgo = ago
        map.set(key, u)
      })
    return map
  }, [today])
  const list = useLiveQuery(() => (tab === 'recent' ? recentFoods(20) : recipeFoods()), [tab])

  const results = useMemo(() => {
    if (!index || !query.trim()) return null
    return searchFoods(index, query, usage ?? new Map())
      .map((id) => byId.get(id))
      .filter((f): f is Food => !!f)
  }, [index, query, usage, byId])
  const savedMeals = results ? (templates ?? []).filter((t) => matchesName(t.name, query)) : []

  // Open Food Facts: millions of packaged products by name or brand. It runs on its own when
  // fewer than three local foods match, otherwise on request (the service allows only a few searches a minute).
  const [online, setOnline] = useState<{ query: string; busy: boolean; rows: NewFood[] } | null>(null)
  const q = query.trim()
  const runOnline = async (text: string) => {
    if (text.length < 3) return
    setOnline({ query: text, busy: true, rows: [] })
    const rowsFound = await searchProducts(text)
    setOnline((cur) => (cur?.query === text ? { query: text, busy: false, rows: rowsFound } : cur))
  }
  const fewLocal = !!results && results.length < 3
  useEffect(() => {
    if (!fewLocal || q.length < 3) return
    const t = window.setTimeout(() => {
      if (online?.query !== q) void runOnline(q)
    }, 1200)
    return () => window.clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fewLocal, q])
  const onlineHere = online && online.query === q ? online : null

  const editButton = (f: Food) => {
    const id = recipeIdOf(f.id)
    return (
      id && (
        <IconButton label={`${f.name} bearbeiten`} className="mr-1.5 text-ink-2" onClick={() => go(`/food/recipe/${id}`)}>
          <IconEdit size={18} />
        </IconButton>
      )
    )
  }
  const foodRow = (f: Food) => {
    const p = usualPortion(f)
    return <Row key={f.id} title={f.name} subtitle={[f.brand, p.label].filter(Boolean).join(' · ')} kcal={(f.per100.kcal * p.grams) / 100} onClick={() => setPicked(f)} aside={editButton(f)} />
  }
  const mealRow = (t: MealTemplate) => (
    <Row key={t.id} title={t.name} subtitle={t.items.map((e) => e.name).join(', ')} kcal={t.items.reduce((n, e) => n + e.macros.kcal, 0)} onClick={() => setTemplate(t)} />
  )

  return (
    <Screen back={back} title="Essen eintragen" subtitle={date !== today ? relativeDay(date, today) : undefined} className="!pt-0">
      <div className="sticky top-[calc(env(safe-area-inset-top)+3.25rem)] z-10 -mx-4 bg-page/70 px-4 pb-3 pt-1 backdrop-blur-xl backdrop-saturate-150">
        <SearchField placeholder="Lebensmittel suchen" value={query} onChange={setQuery} />
      </div>

      {results ? (
        <div className="mt-1">
          {(results.length > 0 || savedMeals.length > 0) && (
            <List>
              {savedMeals.map(mealRow)}
              {results.map(foodRow)}
            </List>
          )}
          {onlineHere && !onlineHere.busy && onlineHere.rows.length > 0 && (
            <>
              <SectionTitle>Aus Open Food Facts</SectionTitle>
              <List>
                {onlineHere.rows.map((p) => (
                  <Row
                    key={p.barcode ?? p.name}
                    title={p.name}
                    subtitle={[p.brand, p.packageAmount ? fmtAmount(p.packageAmount, p.packageUnit ?? 'g') : ''].filter(Boolean).join(' · ') || 'pro 100 g'}
                    kcal={p.per100.kcal}
                    unit={`kcal/100 ${p.packageUnit ?? 'g'}`}
                    onClick={async () => setPicked(await saveFood(p))}
                  />
                ))}
              </List>
              <p className="mt-2 px-1 text-footnote text-ink-2">Produktdaten von Open Food Facts (Open Database License). Werte stammen von Nutzern: bei Bedarf mit der Packung vergleichen.</p>
            </>
          )}
          {results.length === 0 && savedMeals.length === 0 && (!onlineHere || (!onlineHere.busy && onlineHere.rows.length === 0)) && (
            <EmptyState icon={<IconSearch size={28} />} title={`Nichts gefunden für „${query}“`}>
              Probiere ein anderes Wort oder scanne die Packung.
            </EmptyState>
          )}
          {q.length >= 3 &&
            (onlineHere?.busy ? (
              <p className="flex items-center justify-center gap-2 py-4 text-subhead text-ink-2">
                <Spinner className="size-4" /> Suche bei Open Food Facts …
              </p>
            ) : (
              <Button block variant="secondary" className="mt-3" onClick={() => void runOnline(q)}>
                <IconSearch size={18} /> {onlineHere ? 'Nochmal online suchen' : 'Online suchen (Markenprodukte)'}
              </Button>
            ))}
        </div>
      ) : (
        <>
          <div className="mt-1 grid grid-cols-4 gap-2">
            {[
              { label: 'Scannen', icon: <IconBarcode size={26} />, run: () => go(`/food/scan?${qs}`) },
              // straight to the phone's own choice of camera or library
              { label: 'Foto', icon: <IconCamera size={26} />, run: () => (canPhoto ? photo.current?.click() : go(`/food/photo?${qs}`)) },
              { label: 'Sprechen', icon: <IconMic size={26} />, run: () => go(`/food/voice?${qs}`) },
              { label: 'Quick-Add', icon: <IconBolt size={26} />, run: () => go(`/food/quick?${qs}`) },
            ].map((a, i) => (
              <button
                key={a.label}
                type="button"
                onClick={() => {
                  haptic()
                  a.run()
                }}
                style={{ '--i': i } as CSSProperties}
                className="card press animate-rise flex flex-col items-center gap-2 px-0.5 pb-3 pt-3.5 text-center"
              >
                <IconTile tone="food" size={50}>
                  {a.icon}
                </IconTile>
                <span className="block text-footnote font-semibold">{a.label}</span>
              </button>
            ))}
          </div>
          <input
            ref={photo}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              setPendingPhoto(f)
              go(`/food/photo?${qs}`)
            }}
          />

          <Segmented
            className="mt-6"
            size="sm"
            value={tab}
            options={[
              { value: 'recent' as Tab, label: 'Zuletzt' },
              { value: 'recipes' as Tab, label: 'Rezepte' },
            ]}
            onChange={setTab}
          />
          <div className="mt-3 space-y-3">
            {!list ? (
              <div className="flex justify-center py-8 text-ink-2">
                <Spinner />
              </div>
            ) : tab === 'recent' ? (
              list.length ? (
                <List>{list.map(foodRow)}</List>
              ) : (
                <EmptyState icon={<IconFood size={28} />} title="Hier erscheint, was du einträgst">
                  Oben suchen oder einen Barcode scannen.
                </EmptyState>
              )
            ) : (
              <>
                {list.length + (templates?.length ?? 0) > 0 ? (
                  <List>
                    {templates?.map(mealRow)}
                    {list.map(foodRow)}
                  </List>
                ) : (
                  <EmptyState icon={<IconList size={28} />} title="Noch keine Rezepte">
                    Zutaten wiegen, kochen, dann nach Portion oder Gramm eintragen.
                  </EmptyState>
                )}
                <Button block variant="secondary" onClick={() => go('/food/recipe/new')}>
                  <IconPlus size={18} /> Neues Rezept
                </Button>
              </>
            )}
          </div>
        </>
      )}

      <SavedMealSheet template={template} meal={meal} date={date} onClose={closeTemplate} onDone={setMeal} />
      <PortionSheet
        open={!!picked}
        food={picked}
        date={date}
        meal={meal}
        source={query ? 'search' : 'recent'}
        onClose={closePicked}
        onDone={(m) => {
          setMeal(m)
          setPicked(null)
          setQuery('')
        }}
      />
    </Screen>
  )
}
