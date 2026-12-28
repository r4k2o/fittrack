// What could be eaten now: up to three dishes for an empty meal, in a portion that fits the
// day, and what was eaten there last. A tap shows the dish, the plus logs it at once.

import { useNavigate } from 'react-router-dom'
import type { Meal } from '../../../db'
import { formatDayMonth } from '../../../lib/dates'
import { picOf } from '../../../lib/dishes'
import { fmtInt } from '../../../lib/format'
import { portionNumber, portionsText, untilText, type Idea } from '../../../lib/menu'
import { WEEKDAY_SHORT } from '../../../lib/volume'
import { weekdayOf } from '../../../lib/weekplan'
import { deleteEntries, MEAL_LABEL } from '../../../store/diary'
import { eatPortion } from '../../../store/menu'
import { IconPlus, IconPot, IconRepeat } from '../../../ui/icons'
import { cx } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'
import { useObjectUrl } from '../../../hooks'

/** Why it is there: cooked, chosen, or just quickly made. */
function reason(i: Idea, today: string): string {
  if (i.from === 'cooked') return i.until ? `Vorgekocht, ${untilText(i.until, today, (d) => WEEKDAY_SHORT[weekdayOf(d)], formatDayMonth).replace('gut ', '')}` : 'Vorgekocht'
  if (i.from === 'chosen') return ['Ausgesucht', i.recipe.minutes ? `${i.recipe.minutes} Min` : ''].filter(Boolean).join(' · ')
  return i.recipe.minutes ? `${i.recipe.minutes} Min` : 'Idee'
}

function IdeaCard({ idea, meal, today }: { idea: Idea; meal: Meal; today: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const { recipe, per, portion } = idea
  const url = useObjectUrl(recipe.picture?.thumbnail)
  const open = () => navigate(`/food/dish/${recipe.id}?meal=${meal}&n=${portion}`)
  // a pot for several portions has to be cooked first, and that is asked on its page
  const pot = idea.from === 'chosen' && recipe.servings > 1
  const add = async () => {
    if (pot) return open()
    const entry = await eatPortion(recipe, portion, meal, today)
    haptic('success')
    toast({ message: `${recipe.name} · ${fmtInt(entry.macros.kcal)} kcal eingetragen`, action: { label: 'Rückgängig', onClick: () => void deleteEntries([entry.id]) } })
  }
  return (
    <div className="card relative w-[13.5rem] shrink-0 snap-start !p-0">
      <button type="button" onClick={open} className="press flex h-full w-full flex-col p-3.5 text-left">
        <span className="flex items-center gap-2">
          <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl text-xl leading-none" style={{ background: 'color-mix(in srgb, var(--food) var(--tint), transparent)', color: 'var(--food-ink)' }}>
            {url ? <img src={url} alt="" className="size-full object-cover" /> : (picOf(recipe.id) ?? <IconPot size={20} />)}
          </span>
          <span className={cx('min-w-0 flex-1 text-footnote font-semibold leading-tight', idea.from === 'catalogue' ? 'text-ink-2' : 'text-brand-ink')}>{reason(idea, today)}</span>
        </span>
        <span className="mt-2 line-clamp-2 min-h-[2.6em] text-base font-semibold leading-snug">{recipe.name}</span>
        <span className="mt-auto block pr-11 pt-1.5 text-footnote tabular-nums text-ink-2">
          {portion !== 1 && <span className="block">{portionsText(portion)}</span>}
          {fmtInt(per.kcal * portion)} kcal
          <span className="block">{fmtInt(per.protein * portion)} g Eiweiß</span>
        </span>
      </button>
      <button
        type="button"
        aria-label={pot ? `${recipe.name} ansehen und kochen` : `${portionNumber(portion)} × ${recipe.name} eintragen`}
        onClick={() => void add()}
        className="press absolute bottom-2.5 right-2.5 flex size-11 items-center justify-center rounded-full bg-fill text-ink"
      >
        {pot ? <IconPot size={20} /> : <IconPlus size={20} />}
      </button>
    </div>
  )
}

export function MealIdeas({ ideas, meal, today, last }: { ideas: readonly Idea[]; meal: Meal; today: string; last?: { label: string; names: string; kcal: number; onAdd: () => void } }) {
  return (
    <div className="-mx-4 mt-1.5 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none]" role="group" aria-label={`Ideen für ${MEAL_LABEL[meal]}`}>
      {ideas.map((i) => (
        <IdeaCard key={i.recipe.id} idea={i} meal={meal} today={today} />
      ))}
      {last && (
        <button type="button" onClick={last.onAdd} className="press flex w-[11rem] shrink-0 snap-start flex-col rounded-card bg-fill p-3.5 text-left">
          <span className="flex h-9 items-center gap-2 text-footnote font-semibold text-ink-2">
            <IconRepeat size={18} className="shrink-0" />
            <span className="first-letter:uppercase">{last.label}</span>
          </span>
          <span className="mt-2 line-clamp-2 text-base font-semibold leading-snug">{last.names}</span>
          <span className="mt-auto pt-1.5 text-footnote tabular-nums text-ink-2">{fmtInt(last.kcal)} kcal</span>
        </button>
      )}
    </div>
  )
}
