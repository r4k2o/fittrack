import type { Meal } from '../../db'
import { addDays, parseDay, weekStart } from '../../lib/dates'
import type { CalendarMark } from '../../store/plans'
import { WEEKDAY_LONG } from '../../lib/volume'
import { IconApple, IconChevronLeft, IconChevronRight, IconMoon, IconSun, IconSunrise } from '../../ui/icons'
import { cx, IconButton, IconTile, type IconTone } from '../../ui/kit'

const LETTERS = ['M', 'D', 'M', 'D', 'F', 'S', 'S']

const FILL: Record<CalendarMark, string> = {
  planned: 'text-white [background:var(--violet-base)]',
  done: 'btn-accent',
  missed: 'bg-[color-mix(in_srgb,var(--train)_16%,transparent)]',
}
const MARK_TEXT: Record<CalendarMark, string> = { planned: 'Training geplant', done: 'trainiert', missed: 'Training verpasst' }

/**
 * A week of days: tap one to select it; arrows move a week. Dots mark days with data.
 * With `training` the training days are filled and the selected day gets an outline.
 */
export function WeekStrip({
  selected,
  today,
  onSelect,
  marked,
  training,
  onWeek,
}: {
  selected: string
  today: string
  onSelect?: (day: string) => void
  marked?: ReadonlySet<string>
  training?: ReadonlyMap<string, CalendarMark>
  onWeek?: (monday: string) => void
}) {
  const monday = weekStart(selected)
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  return (
    <div className="card flex items-center gap-0.5 p-1.5">
      {onWeek && (
        <IconButton label="Vorherige Woche" className={cx('text-ink-2', training ? '!w-7' : 'size-9')} onClick={() => onWeek(addDays(monday, -7))}>
          <IconChevronLeft size={18} />
        </IconButton>
      )}
      <div className={cx('grid flex-1 grid-cols-7', training ? 'gap-1.5 px-0.5 py-1' : 'gap-0.5')}>
        {days.map((d, i) => {
          const isSel = d === selected
          const isToday = d === today
          const mark = training?.get(d)
          const solid = mark === 'planned' || mark === 'done'
          const dark = isSel && !training
          const inner = (
            <>
              <span className={cx('text-[13px] font-semibold', dark ? 'text-page/70' : solid ? 'opacity-75' : 'text-ink-3')}>{LETTERS[i]}</span>
              <span className={cx('text-[19px] font-bold leading-tight tabular-nums', dark ? 'text-page' : solid ? '' : isToday ? 'text-[var(--today-ink)]' : 'text-ink')}>{parseDay(d).getDate()}</span>
              {marked && <span className={cx('mt-0.5 size-1 rounded-full', marked.has(d) ? (dark ? 'bg-page' : 'bg-ink-3') : 'bg-transparent')} />}
            </>
          )
          const cls = cx(
            'flex flex-col items-center rounded-[16px] py-2 transition-[background-color,box-shadow] duration-200',
            dark ? 'bg-ink' : mark ? FILL[mark] : onSelect && 'active:bg-fill',
            isSel && training && 'ring-[2.5px] ring-ink ring-offset-[1.5px] ring-offset-[var(--surface)]',
          )
          return onSelect ? (
            <button key={d} type="button" aria-label={`${WEEKDAY_LONG[i]}, ${parseDay(d).getDate()}.${mark ? `, ${MARK_TEXT[mark]}` : ''}`} aria-pressed={isSel} className={cls} onClick={() => onSelect(d)}>
              {inner}
            </button>
          ) : (
            <div key={d} className={cls}>
              {inner}
            </div>
          )
        })}
      </div>
      {onWeek && (
        <IconButton label="Nächste Woche" className={cx('text-ink-2', training ? '!w-7' : 'size-9')} onClick={() => onWeek(addDays(monday, 7))}>
          <IconChevronRight size={18} />
        </IconButton>
      )}
    </div>
  )
}

const MEAL_TONE: Record<Meal, IconTone> = {
  breakfast: 'amber',
  lunch: 'food',
  dinner: 'indigo',
  snacks: 'pink',
}

export function MealIcon({ meal, size = 32 }: { meal: Meal; size?: number }) {
  const glyph = size * 0.56
  const Icon = meal === 'breakfast' ? IconSunrise : meal === 'lunch' ? IconSun : meal === 'dinner' ? IconMoon : IconApple
  return (
    <IconTile tone={MEAL_TONE[meal]} size={size}>
      <Icon size={glyph} strokeWidth={2.2} />
    </IconTile>
  )
}
