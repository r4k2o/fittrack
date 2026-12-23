// The weekly summary on top of Progress: one card with one button. It opens the review
// of the week and leads on to planning the next one. Green while it is due (Sunday and
// Monday) and, with the planned days, once it is done; quiet on the other days.

import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { useToday } from '../../hooks'
import { addDays, formatDayMonth, weekStart } from '../../lib/dates'
import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../../lib/volume'
import { REVIEW_WEEKDAY, reviewWeekFor, weekdayOf } from '../../lib/weekplan'
import { getCheckin } from '../../store/weekplan'
import { IconCalendar, IconCheck, IconPlay } from '../../ui/icons'
import { cx } from '../../ui/kit'

export function WeeklySummary() {
  const navigate = useNavigate()
  const today = useToday()
  const week = reviewWeekFor(today)
  const checkin = useLiveQuery(() => getCheckin(week), [week])
  if (checkin === undefined) return <div className="card h-[108px]" />

  const dow = weekdayOf(today)
  const due = !checkin && (dow === REVIEW_WEEKDAY || dow === 0)
  const range = `${formatDayMonth(week)} bis ${formatDayMonth(addDays(week, 6))}`
  const planned = checkin?.slots?.length ? checkin.slots.map((s) => WEEKDAY_SHORT[s.weekday]).join(', ') : null
  const plannedWeek = checkin?.plannedWeek === weekStart(today) ? 'Diese Woche' : 'Nächste Woche'
  const sub = checkin ? (planned ? `${plannedWeek}: ${planned}` : range) : due ? range : `Fällig am ${WEEKDAY_LONG[REVIEW_WEEKDAY]}`
  const colored = due || !!checkin

  return (
    <section className={cx('animate-rise', colored ? 'grad-card grad-green p-5' : 'card p-5')}>
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-title2">
            <IconCalendar size={24} className="shrink-0" /> Weekly Summary
          </h2>
          <p className={cx('mt-1 flex items-center gap-1.5 text-subhead', colored ? 'text-white/85' : 'text-ink-2')}>
            {checkin && <IconCheck size={16} className="shrink-0" />}
            {sub}
          </p>
        </div>
        <button
          type="button"
          aria-label={checkin ? 'Weekly Summary noch einmal ansehen' : 'Weekly Summary starten'}
          onClick={() => navigate('/progress/review')}
          className={cx(
            'press flex size-[60px] shrink-0 items-center justify-center rounded-full',
            colored ? 'btn-on-color' : 'btn-primary',
          )}
        >
          <IconPlay size={30} className="translate-x-px" />
        </button>
      </div>
    </section>
  )
}
