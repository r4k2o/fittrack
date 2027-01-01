import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db, type DiaryEntry, type Food, type Meal } from '../../db'
import { useToday } from '../../hooks'
import { addDays, formatDayLong, relativeDay, weekStart } from '../../lib/dates'
import { shareText } from '../../lib/dish'
import { count, fmt1, fmt2, fmtInt } from '../../lib/format'
import { servingLabel } from '../../lib/recipes'
import { WEEKDAY_LONG } from '../../lib/volume'
import { weekdayOf } from '../../lib/weekplan'
import { itemName, useBasket } from '../../store/basket'
import { copyEntries, daysWithEntries, deleteEntries, foodFromEntry, MEAL_LABEL, mealForNow, MEALS, mealsBefore, restoreEntries } from '../../store/diary'
import { ideasForToday } from '../../store/menu'
import { deleteMealTemplate, recipeFood, saveMealTemplate } from '../../store/recipes'
import { IconCalendar, IconChevronDown, IconCopy, IconDots, IconPlus, IconPot, IconRepeat, IconStar, IconTrash } from '../../ui/icons'
import { CalendarDialog } from '../../ui/Calendar'
import type { DayMark } from '../../ui/dayMarks'
import { Button, cx, Group, IconButton, ListRow, Screen, Sheet, SwipeRow, TextInput, TodayButton } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { AdaptiveCard } from '../shared/AdaptiveCard'
import { NutritionCard } from '../shared/NutritionCard'
import { WeekStrip } from '../shared/WeekStrip'
import { useLogBasket } from './BasketBar'
import { KitchenCard } from './kitchen/KitchenCard'
import { MealIdeas } from './kitchen/MealIdeas'
import { DishSheet } from './DishSheet'
import { PortionSheet } from './PortionSheet'

const NO_MARKS = new Map<string, DayMark>()

/** "heute", "morgen" or a short date, for use inside a sentence. */
function dayInSentence(day: string, today: string): string {
  const r = relativeDay(day, today)
  return ['Heute', 'Gestern', 'Morgen'].includes(r) ? r.toLowerCase() : r
}

/** "wie gestern", or the weekday for a meal from earlier in the week. */
function likeDay(day: string, today: string): string {
  return day === today ? 'wie heute' : day === addDays(today, -1) ? 'wie gestern' : `wie am ${WEEKDAY_LONG[weekdayOf(day)]}`
}

function entryAmount(e: DiaryEntry): string {
  if (e.parts) return [count(e.parts.length, 'Zutat', 'Zutaten'), e.share && e.share !== 1 ? `${shareText(e.share)} gegessen` : `${fmtInt(e.grams ?? 0)} g`].join(' · ')
  const amount = e.servingName && e.servingCount ? `${fmt2(e.servingCount)} × ${servingLabel(e.servingName)}` : e.grams ? `${fmt1(e.grams)} g` : e.source === 'quick' ? 'Quick-Add' : ''
  // Entries from a meal photo stay marked, since their grams started as a model's guess.
  return e.source === 'photo' ? `${amount} · vom Foto` : amount
}

export default function Diary() {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const date = params.get('d') ?? today
  const setDate = (d: string) => setParams(d === today ? {} : { d }, { replace: true })
  const entries = useLiveQuery(() => db.diaryEntries.where('date').equals(date).toArray(), [date])
  const before = useLiveQuery(async () => ({ date, meals: await mealsBefore(date) }), [date])
  const waiting = useBasket(date)
  const logWaiting = useLogBasket()
  const due = mealForNow()
  const ideas = useLiveQuery(async () => ({ date, meals: date === today ? await ideasForToday(today, due) : null }), [date, today, due])
  /** Later meals keep their ideas folded away, so the page stays short; this one was opened. */
  const [openIdeas, setOpenIdeas] = useState<Meal | null>(null)
  const week = weekStart(date)
  const logged = useLiveQuery(async () => new Map<string, DayMark>([...(await daysWithEntries(addDays(week, -7), addDays(week, 14)))].map((d) => [d, 'logged'])), [week])
  const [editing, setEditing] = useState<{ entry: DiaryEntry; food: Food } | null>(null)
  /** The dish whose ingredients can be changed, and the ones that show them in the list. */
  const [dish, setDish] = useState<DiaryEntry | null>(null)
  const [unfoldedDishes, setUnfoldedDishes] = useState<readonly string[]>([])
  const [mealMenu, setMealMenu] = useState<Meal | null>(null)
  const [copyMeal, setCopyMeal] = useState<Meal | null>(null)
  const [pickDay, setPickDay] = useState(false)
  // the days with entries in the calendar's month
  const [month, setMonth] = useState<[string, string]>([date, date])
  const monthDays = useLiveQuery(() => daysWithEntries(month[0], month[1]), [month])
  const showMonth = useCallback((from: string, to: string) => setMonth([from, to]), [])
  const closePick = useCallback(() => setPickDay(false), [])
  const closeCopy = useCallback(() => setCopyMeal(null), [])
  const [saving, setSaving] = useState<{ meal: Meal; name: string } | null>(null)

  const sorted = (entries ?? []).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const byMeal = (m: Meal) => sorted.filter((e) => e.meal === m)
  const addTo = (meal: Meal) => {
    haptic()
    navigate(`/food/add?meal=${meal}${date !== today ? `&d=${date}` : ''}`)
  }
  const nextDay = date === today ? addDays(today, 1) : today

  const openEntry = async (e: DiaryEntry) => {
    if (e.parts) return setDish(e)
    if (e.source === 'quick' || (!e.foodId && !e.grams)) {
      navigate(`/food/quick?edit=${e.id}`)
      return
    }
    const food = (e.foodId ? await db.foods.get(e.foodId) : e.recipeId ? await recipeFood(e.recipeId) : undefined) ?? foodFromEntry(e)
    if (food) setEditing({ entry: e, food })
  }

  const copy = async (rows: DiaryEntry[], to: string, label: string) => {
    if (!rows.length) return
    const copies = await copyEntries(rows, to)
    haptic()
    toast({ message: `${label} auf ${dayInSentence(to, today)} kopiert`, action: { label: 'Rückgängig', onClick: () => void deleteEntries(copies.map((c) => c.id)) } })
  }

  const repeat = async (meal: Meal, rows: DiaryEntry[], like: string) => {
    const copies = await copyEntries(rows, date)
    haptic('success')
    toast({ message: `${MEAL_LABEL[meal]} ${like} eingetragen`, action: { label: 'Rückgängig', onClick: () => void deleteEntries(copies.map((c) => c.id)) } })
  }

  const saveMeal = async () => {
    if (!saving?.name.trim()) return
    const rows = byMeal(saving.meal)
    const t = await saveMealTemplate(saving.name, rows)
    setSaving(null)
    haptic('success')
    toast({ message: `„${t.name}“ gespeichert`, action: { label: 'Rückgängig', onClick: () => void deleteMealTemplate(t.id) } })
  }

  const remove = async (ids: string[], label: string) => {
    const rows = await deleteEntries(ids)
    haptic()
    toast({ message: `${label} gelöscht`, action: { label: 'Rückgängig', onClick: () => restoreEntries(rows) } })
  }

  return (
    <Screen
      title="Essen"
      subtitle={date === today ? formatDayLong(date) : relativeDay(date, today)}
      actions={
        <>
          {date !== today && <TodayButton onClick={() => setDate(today)} />}
          <IconButton label="Tag wählen" variant="fill" onClick={() => setPickDay(true)}>
            <IconCalendar size={20} />
          </IconButton>
        </>
      }
    >
      <WeekStrip selected={date} today={today} onSelect={setDate} onWeek={(monday) => setDate(monday)} marks={logged ?? NO_MARKS} />

      <NutritionCard date={date} className="mt-4" />
      {waiting.length > 0 && (
        <div className="card animate-rise mt-3 flex items-center gap-3 p-3 pl-4">
          <button type="button" className="min-h-11 min-w-0 flex-1 text-left" onClick={() => addTo(waiting[0].meal)}>
            <span className="block truncate text-base font-semibold">{count(waiting.length, 'Lebensmittel', 'Lebensmittel')} noch offen</span>
            <span className="block truncate text-subhead text-ink-2">{waiting.map(itemName).join(', ')}</span>
          </button>
          <Button size="sm" onClick={() => void logWaiting(waiting)}>
            Eintragen
          </Button>
        </div>
      )}
      {date === today && <KitchenCard today={today} className="mt-3" />}

      {MEALS.map((meal, i) => {
        const rows = byMeal(meal)
        const kcal = rows.reduce((n, e) => n + e.macros.kcal, 0)
        const protein = rows.reduce((n, e) => n + e.macros.protein, 0)
        const last = entries && !rows.length && before?.date === date ? before.meals.get(meal) : undefined
        const forMeal = entries && !rows.length && ideas?.date === date ? ideas.meals?.get(meal) : undefined
        const first = MEALS.find((m) => ideas?.meals?.get(m)?.length)
        const unfolded = meal === first || meal === openIdeas
        return (
          <section key={meal} className="animate-rise mt-6" style={{ '--i': i } as CSSProperties}>
            <div className="flex min-h-11 items-center gap-1 pl-1">
              <h2 className="min-w-0 flex-1 text-title3">
                {MEAL_LABEL[meal]}
                {rows.length > 0 && (
                  <span className="block text-subhead font-normal tabular-nums text-ink-2">
                    {fmtInt(kcal)} kcal · {fmtInt(protein)} g Eiweiß
                  </span>
                )}
              </h2>
              {rows.length > 0 && (
                <IconButton label={`${MEAL_LABEL[meal]}: Optionen`} className="text-ink-2" onClick={() => setMealMenu(meal)}>
                  <IconDots size={20} />
                </IconButton>
              )}
              <IconButton label={`${MEAL_LABEL[meal]}: hinzufügen`} variant="fill" onClick={() => addTo(meal)}>
                <IconPlus size={20} />
              </IconButton>
            </div>
            {rows.length > 0 && (
              <div className="card mt-1.5 divide-y divide-line overflow-hidden">
                {rows.map((e) => (
                  <SwipeRow
                    key={e.id}
                    onTap={() => void openEntry(e)}
                    actions={[
                      { label: dayInSentence(nextDay, today) === 'morgen' ? 'Morgen' : 'Heute', icon: <IconCopy size={18} />, tone: 'neutral', onClick: () => void copy([e], nextDay, e.name) },
                      { label: 'Löschen', icon: <IconTrash size={18} />, tone: 'danger', onClick: () => void remove([e.id], e.name) },
                    ]}
                  >
                    <div className="flex min-h-[60px] cursor-pointer items-center gap-3 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className={cx('text-base', e.parts ? 'line-clamp-2 leading-snug' : 'truncate')}>{e.name}</p>
                        <p className="truncate text-subhead text-ink-2">{[e.brand, entryAmount(e)].filter(Boolean).join(' · ')}</p>
                      </div>
                      <p className="shrink-0 text-base tabular-nums text-ink-2">{fmtInt(e.macros.kcal)} kcal</p>
                      {e.parts && (
                        <button
                          type="button"
                          aria-label={`Zutaten von ${e.name}`}
                          aria-expanded={unfoldedDishes.includes(e.id)}
                          className="press -my-2 -mr-3 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            haptic()
                            setUnfoldedDishes((cur) => (cur.includes(e.id) ? cur.filter((id) => id !== e.id) : [...cur, e.id]))
                          }}
                        >
                          <IconChevronDown size={18} className={cx('transition-transform duration-300', unfoldedDishes.includes(e.id) && 'rotate-180')} />
                        </button>
                      )}
                    </div>
                    {e.parts && unfoldedDishes.includes(e.id) && (
                      <ul className="animate-in cursor-pointer space-y-1.5 px-4 pb-3.5 text-subhead text-ink-2">
                        {e.parts.map((p, n) => (
                          <li key={n} className="flex gap-3 tabular-nums">
                            <span className="min-w-0 flex-1 truncate">{p.name}</span>
                            <span>{fmtInt(p.grams * (e.share ?? 1))} g</span>
                            <span className="w-16 text-right">{fmtInt(p.macros.kcal * (e.share ?? 1))} kcal</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </SwipeRow>
                ))}
              </div>
            )}
            {!!forMeal?.length && unfolded && (
              <MealIdeas
                ideas={forMeal}
                meal={meal}
                today={today}
                last={
                  last && {
                    label: likeDay(last.date, today),
                    names: last.entries.map((e) => e.name).join(', '),
                    kcal: last.entries.reduce((n, e) => n + e.macros.kcal, 0),
                    onAdd: () => void repeat(meal, last.entries, likeDay(last.date, today)),
                  }
                }
              />
            )}
            {!!forMeal?.length && !unfolded && (
              <button
                type="button"
                aria-expanded={false}
                onClick={() => {
                  haptic()
                  setOpenIdeas(meal)
                }}
                className="press mt-1.5 flex min-h-[60px] w-full items-center gap-3 rounded-card bg-fill px-4 py-2.5 text-left"
              >
                <IconPot size={20} className="shrink-0 text-ink-2" />
                <span className="min-w-0 flex-1">
                  <span className="block text-base">Ideen</span>
                  <span className="block truncate text-subhead text-ink-2">{forMeal.map((x) => x.recipe.name).join(', ')}</span>
                </span>
                <IconChevronDown size={18} className="shrink-0 text-ink-3" />
              </button>
            )}
            {last && !forMeal?.length && (
              <button
                type="button"
                onClick={() => void repeat(meal, last.entries, likeDay(last.date, today))}
                className="press mt-1.5 flex min-h-[60px] w-full items-center gap-3 rounded-card bg-fill px-4 py-2.5 text-left"
              >
                <IconRepeat size={20} className="shrink-0 text-ink-2" />
                <span className="min-w-0 flex-1">
                  <span className="block text-base first-letter:uppercase">{likeDay(last.date, today)}</span>
                  <span className="block truncate text-subhead text-ink-2">{last.entries.map((e) => e.name).join(', ')}</span>
                </span>
                <span className="shrink-0 text-base tabular-nums text-ink-2">{fmtInt(last.entries.reduce((n, e) => n + e.macros.kcal, 0))} kcal</span>
              </button>
            )}
          </section>
        )
      })}

      <div className="mt-6">
        <AdaptiveCard />
      </div>

      <DishSheet entry={dish} onClose={() => setDish(null)} />
      <PortionSheet
        open={!!editing}
        food={editing?.food ?? null}
        entry={editing?.entry}
        date={date}
        meal={editing?.entry.meal ?? 'breakfast'}
        onClose={() => setEditing(null)}
        onDone={() => setEditing(null)}
      />

      <Sheet open={!!mealMenu} onClose={() => setMealMenu(null)} title={mealMenu ? MEAL_LABEL[mealMenu] : ''}>
        {mealMenu && (
          <div className="space-y-4">
            <Group>
              {date !== today && (
                <ListRow
                  icon={<IconCopy size={20} />}
                  title="Auf heute kopieren"
                  onClick={() => {
                    void copy(byMeal(mealMenu), today, MEAL_LABEL[mealMenu])
                    setMealMenu(null)
                  }}
                />
              )}
              {addDays(date, 1) !== today && (
                <ListRow
                  icon={<IconCopy size={20} />}
                  title={`Auf ${dayInSentence(addDays(date, 1), today)} kopieren`}
                  onClick={() => {
                    void copy(byMeal(mealMenu), addDays(date, 1), MEAL_LABEL[mealMenu])
                    setMealMenu(null)
                  }}
                />
              )}
              <ListRow
                icon={<IconCalendar size={20} />}
                title="Auf anderen Tag kopieren"
                onClick={() => {
                  setCopyMeal(mealMenu)
                  setMealMenu(null)
                }}
              />
              <ListRow
                icon={<IconStar size={20} />}
                title="Als Mahlzeit speichern"
                subtitle="Später mit einem Tippen eintragen"
                onClick={() => {
                  setSaving({ meal: mealMenu, name: '' })
                  setMealMenu(null)
                }}
              />
              <ListRow
                icon={<IconTrash size={20} />}
                title="Mahlzeit löschen"
                destructive
                onClick={() => {
                  void remove(
                    byMeal(mealMenu).map((e) => e.id),
                    MEAL_LABEL[mealMenu],
                  )
                  setMealMenu(null)
                }}
              />
            </Group>
          </div>
        )}
      </Sheet>

      <Sheet
        open={!!saving}
        onClose={() => setSaving(null)}
        title="Als Mahlzeit speichern"
        footer={
          <Button block size="lg" disabled={!saving?.name.trim()} onClick={() => void saveMeal()}>
            Speichern
          </Button>
        }
      >
        {saving && (
          <div className="space-y-3 pb-1">
            <TextInput autoFocus placeholder="z. B. Frühstück wie immer" value={saving.name} onChange={(e) => setSaving({ ...saving, name: e.target.value })} />
            <p className="px-1 text-subhead text-ink-2">{byMeal(saving.meal).map((e) => e.name).join(', ')}</p>
          </div>
        )}
      </Sheet>

      <CalendarDialog open={pickDay} onClose={closePick} value={date} today={today} onSelect={setDate} marked={monthDays} onMonth={showMonth} />
      <CalendarDialog
        open={!!copyMeal}
        onClose={closeCopy}
        title={copyMeal ? `${MEAL_LABEL[copyMeal]} kopieren auf` : undefined}
        value={date}
        today={today}
        onSelect={(d) => copyMeal && void copy(byMeal(copyMeal), d, MEAL_LABEL[copyMeal])}
        marked={monthDays}
        onMonth={showMonth}
      />
    </Screen>
  )
}
