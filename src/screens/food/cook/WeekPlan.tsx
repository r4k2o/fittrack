// The week plan: dishes for several days from the pantry, chosen by the model and
// checked by the app. What is missing goes onto the shopping list in one tap; after
// shopping, the receipt fills the pantry and ticks the list off.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { aiConfig } from '../../../adapters/vision'
import { useDayLeft, useSetting, useTarget, useToday } from '../../../hooks'
import { addDays, formatDayLong, localDay } from '../../../lib/dates'
import { count, fmtInt } from '../../../lib/format'
import { personalMinutes, shoppingNeeds, type CheckedRecipe, type MealKind } from '../../../lib/kitchen'
import { addNeedsToShopping, checkPlan, makeWeekPlan } from '../../../store/cooking'
import { MEAL_LABEL } from '../../../store/diary'
import { IconAlert, IconCalendar, IconCart, IconChevronRight } from '../../../ui/icons'
import { Button, Card, Chip, EmptyState, Field, Notice, Screen, SectionTitle, Segmented, Spinner } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'
import { RecipeSheet } from './RecipeSheet'

const PLAN_MEALS: MealKind[] = ['breakfast', 'lunch', 'dinner']

export default function WeekPlan() {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const cfg = useLiveQuery(async () => (await aiConfig()) ?? null, [])
  const plan = useSetting('weekPlan')
  const target = useTarget(today)
  const left = useDayLeft(today)
  const ratios = useSetting('cookRatios') ?? []
  const checked = useLiveQuery(async () => (plan ? checkPlan(plan.days) : null), [plan])
  const [days, setDays] = useState(5)
  const [meals, setMeals] = useState<MealKind[]>(['dinner'])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<{ recipe: CheckedRecipe; meal: MealKind } | null>(null)
  const [editing, setEditing] = useState(false)

  const create = async () => {
    if (!cfg || !meals.length) return
    setBusy(true)
    setError(null)
    try {
      await makeWeekPlan(cfg, { days, meals, maxMinutes: 45, kcalTarget: target?.kcal ?? null, proteinTarget: target?.proteinG ?? null })
      haptic('success')
      setEditing(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const all = (checked ?? []).flatMap((d) => d.meals)
  // across the whole plan: two dishes can each fit while together they need more than is there
  const missing = shoppingNeeds(all).length
  const startDay = plan ? localDay(new Date(plan.createdAt)) : today

  const shop = async () => {
    const n = await addNeedsToShopping(all)
    haptic('success')
    toast({ message: `${count(n, 'Eintrag', 'Einträge')} auf der Einkaufsliste`, action: { label: 'Zeigen', onClick: () => navigate('/food/shopping') } })
  }

  const form = (
    <Card className="mt-2 space-y-5">
      <Field label="Tage" group>
        <Segmented value={days} onChange={setDays} options={[3, 5, 7].map((d) => ({ value: d, label: `${d} Tage` }))} />
      </Field>
      <Field label="Mahlzeiten" group>
        <div className="flex flex-wrap gap-2">
          {PLAN_MEALS.map((m) => (
            <Chip key={m} active={meals.includes(m)} onClick={() => setMeals((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]))}>
              {MEAL_LABEL[m]}
            </Chip>
          ))}
        </div>
      </Field>
      <Button block size="lg" disabled={!cfg || busy || !meals.length} onClick={() => void create()}>
        {busy ? (
          <>
            <Spinner className="size-5" /> Plane …
          </>
        ) : plan ? (
          'Neuen Plan erstellen'
        ) : (
          'Plan erstellen'
        )}
      </Button>
      <p className="text-[15px] text-ink-2">Nutzt zuerst, was im Vorrat ist. Was fehlt, kommt auf Wunsch auf die Einkaufsliste.</p>
    </Card>
  )

  return (
    <Screen back="/food/cook" title="Wochenplan">
      {cfg === null && (
        <Notice tone="warn" className="mt-2">
          Der Wochenplan braucht einen KI-Zugang.
        </Notice>
      )}
      {(!plan || editing) && form}
      {error && (
        <Notice tone="danger" className="mt-4">
          {error}
        </Notice>
      )}

      {plan && !editing && (
        <>
          <div className="mt-2 flex gap-2">
            <Button className="flex-1" disabled={!missing} onClick={() => void shop()}>
              <IconCart size={18} /> {missing ? `${count(missing, 'Zutat', 'Zutaten')} einkaufen` : 'Alles da'}
            </Button>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Neu planen
            </Button>
          </div>
          {!checked && (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          )}
          {checked?.map((d) => (
            <section key={d.day}>
              <SectionTitle>{formatDayLong(addDays(startDay, d.day - 1))}</SectionTitle>
              <div className="card divide-y divide-line overflow-hidden !p-0">
                {d.meals.map((r, i) => {
                  const meal = plan.days.find((x) => x.day === d.day)?.meals[i]?.meal ?? 'dinner'
                  return (
                    <button key={i} type="button" onClick={() => setOpen({ recipe: r, meal })} className="press-row flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] text-ink-2">{MEAL_LABEL[meal]}</span>
                        <span className="block truncate text-[17px]">{r.recipe.name}</span>
                        <span className="flex items-center gap-1.5 truncate text-[15px] text-ink-2">
                          {r.missing.length > 0 && <IconAlert size={14} className="shrink-0 text-warn" />}
                          {personalMinutes(r.recipe, ratios)} min · {fmtInt(r.macros.kcal)} kcal · {fmtInt(r.macros.protein)} g Eiweiß
                          {r.missing.length > 0 && ` · ${r.missing.length} fehlt`}
                        </span>
                      </span>
                      <IconChevronRight size={18} className="shrink-0 text-ink-3" />
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </>
      )}
      {!plan && !busy && cfg && (
        <EmptyState icon={<IconCalendar size={30} />} title="Noch kein Plan">
          Wähle Tage und Mahlzeiten – der Plan richtet sich nach deinem Vorrat und deinen Zielen.
        </EmptyState>
      )}

      <RecipeSheet recipe={open?.recipe ?? null} meal={open?.meal ?? 'dinner'} left={left} onClose={() => setOpen(null)} />
    </Screen>
  )
}
