// A saved meal before it is logged: what is in it, and which meal it goes to.

import { useEffect, useState } from 'react'
import type { Meal, MealTemplate } from '../../db'
import { localDay, relativeDay } from '../../lib/dates'
import { fmtInt } from '../../lib/format'
import { deleteEntries, MEAL_LABEL } from '../../store/diary'
import { deleteMealTemplate, logMealTemplate, restoreMealTemplate } from '../../store/recipes'
import { IconTrash } from '../../ui/icons'
import { Button, Sheet } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { MealChoice } from './MealChoice'

interface Props {
  template: MealTemplate | null
  meal: Meal
  date: string
  onClose: () => void
  onDone: (meal: Meal) => void
}

export function SavedMealSheet({ template: t, meal: suggested, date, onClose, onDone }: Props) {
  const toast = useToast()
  const [meal, setMeal] = useState(suggested)
  useEffect(() => {
    if (t) setMeal(suggested)
  }, [t, suggested])
  if (!t) return null

  const add = async () => {
    const rows = await logMealTemplate(t, meal, date)
    haptic('success')
    toast({ message: `${t.name} · ${fmtInt(rows.reduce((n, e) => n + e.macros.kcal, 0))} kcal eingetragen`, action: { label: 'Rückgängig', onClick: () => void deleteEntries(rows.map((r) => r.id)) } })
    onDone(meal)
    onClose()
  }

  const remove = async () => {
    const row = await deleteMealTemplate(t.id)
    onClose()
    if (row) toast({ message: `${row.name} gelöscht`, action: { label: 'Rückgängig', onClick: () => restoreMealTemplate(row) } })
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={<span className="block truncate">{t.name}</span>}
      footer={
        <div className="flex gap-2">
          <Button variant="danger" size="lg" aria-label="Gespeicherte Mahlzeit löschen" className="!px-4" onClick={() => void remove()}>
            <IconTrash size={20} />
          </Button>
          <Button className="flex-1" size="lg" onClick={() => void add()}>
            Zu {MEAL_LABEL[meal]} hinzufügen
            {date !== localDay() ? ` · ${relativeDay(date)}` : ''}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        <ul className="divide-y divide-line rounded-2xl bg-fill px-4">
          {t.items.map((e, i) => (
            <li key={i} className="flex min-h-11 items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate">{e.name}</span>
              <span className="shrink-0 tabular-nums text-ink-2">{fmtInt(e.macros.kcal)} kcal</span>
            </li>
          ))}
        </ul>
        <MealChoice value={meal} onChange={setMeal} />
      </div>
    </Sheet>
  )
}
