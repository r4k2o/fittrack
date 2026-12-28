import { addDays, parseDay, weekStart } from '../../lib/dates'
import { WEEKDAY_LONG } from '../../lib/volume'
import { IconChevronLeft, IconChevronRight } from '../../ui/icons'
import { cx, IconButton } from '../../ui/kit'
import { isSolid, MARK_FILL, MARK_TEXT, type DayMark } from '../../ui/dayMarks'

const LETTERS = ['M', 'D', 'M', 'D', 'F', 'S', 'S']

/**
 * A week of days: tap one to select it; arrows move a week. A filled day has something on
 * it, the outline is the selected day; the same on Food and on Training.
 */
export function WeekStrip({
  selected,
  today,
  onSelect,
  onWeek,
  marks,
}: {
  selected: string
  today: string
  onSelect: (day: string) => void
  onWeek: (monday: string) => void
  marks: ReadonlyMap<string, DayMark>
}) {
  const monday = weekStart(selected)
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  return (
    <div className="card flex items-center gap-0.5 p-1.5">
      <IconButton label="Vorherige Woche" className="!w-7 text-ink-2" onClick={() => onWeek(addDays(monday, -7))}>
        <IconChevronLeft size={18} />
      </IconButton>
      <div className="grid flex-1 grid-cols-7 gap-1.5 px-0.5 py-1">
        {days.map((d, i) => {
          const isSel = d === selected
          const mark = marks.get(d)
          const solid = isSolid(mark)
          return (
            <button
              key={d}
              type="button"
              aria-label={`${WEEKDAY_LONG[i]}, ${parseDay(d).getDate()}.${mark ? `, ${MARK_TEXT[mark]}` : ''}`}
              aria-pressed={isSel}
              className={cx(
                'flex flex-col items-center rounded-2xl py-2 transition-[background-color,box-shadow] duration-200',
                mark ? MARK_FILL[mark] : 'active:bg-fill',
                isSel && 'ring-2 ring-ink ring-offset-2 ring-offset-[var(--surface)]',
              )}
              onClick={() => onSelect(d)}
            >
              <span className={cx('text-footnote font-semibold', solid ? 'opacity-80' : 'text-ink-2')}>{LETTERS[i]}</span>
              <span className={cx('text-title3 tabular-nums', !solid && d === today && 'text-[var(--today-ink)]')}>{parseDay(d).getDate()}</span>
            </button>
          )
        })}
      </div>
      <IconButton label="Nächste Woche" className="!w-7 text-ink-2" onClick={() => onWeek(addDays(monday, 7))}>
        <IconChevronRight size={18} />
      </IconButton>
    </div>
  )
}
