// Which meal it goes to: the last choice before anything is logged, the same everywhere.

import type { Meal } from '../../db'
import { MEAL_LABEL, MEALS } from '../../store/diary'
import { Segmented } from '../../ui/kit'

const OPTIONS = MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))

export function MealChoice({ value, onChange }: { value: Meal; onChange: (m: Meal) => void }) {
  return <Segmented size="sm" value={value} options={OPTIONS} onChange={onChange} />
}
