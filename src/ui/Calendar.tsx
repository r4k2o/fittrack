// A month calendar in a card in the middle of the screen: large days, tap one to choose
// it. Arrows and a swipe change the month. Days can carry a dot (there is data) or a colour
// (a workout is planned or done), explained below the month.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { localDay, parseDay, weekStart, addDays } from '../lib/dates'
import { IconChevronLeft, IconChevronRight } from './icons'
import { isSolid, MARK_FILL, MARK_TEXT, type DayMark } from './dayMarks'
import { cx, IconButton } from './kit'
import { haptic } from './motion'

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const LEGEND: { mark: DayMark; label: string }[] = [
  { mark: 'done', label: 'Trainiert' },
  { mark: 'planned', label: 'Geplant' },
  { mark: 'missed', label: 'Verpasst' },
]
const monthFmt = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' })
const dayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

const shiftMonth = (first: string, n: number) => {
  const d = parseDay(first)
  return localDay(new Date(d.getFullYear(), d.getMonth() + n, 1))
}

export function CalendarDialog({
  open,
  onClose,
  value,
  today,
  onSelect,
  marked,
  marks,
  onMonth,
  title,
}: {
  open: boolean
  onClose: () => void
  value: string
  today: string
  onSelect: (day: string) => void
  /** Days with data get a dot. */
  marked?: ReadonlySet<string>
  /** Days filled in a colour, as in the week strip. */
  marks?: ReadonlyMap<string, DayMark>
  /** The first and last day on show, to load the marks for. */
  onMonth?: (from: string, to: string) => void
  title?: ReactNode
}) {
  const [first, setFirst] = useState(() => `${value.slice(0, 7)}-01`)
  const [move, setMove] = useState(0)
  const swipe = useRef<number | null>(null)
  useEffect(() => {
    if (open) {
      setFirst(`${value.slice(0, 7)}-01`)
      setMove(0)
    }
  }, [open, value])
  const start = weekStart(first)
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const last = days[41]
  useEffect(() => {
    if (open) onMonth?.(start, last)
  }, [open, onMonth, start, last])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null

  const go = (n: number) => {
    haptic()
    setMove(n)
    setFirst(shiftMonth(first, n))
  }
  const choose = (d: string) => {
    haptic()
    onSelect(d)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Tag wählen'}>
      <button type="button" aria-label="Schließen" className="animate-fade absolute inset-0 bg-black/45 backdrop-blur-[6px]" onClick={onClose} />
      <div
        className="animate-pop relative w-full max-w-md touch-pan-y rounded-card bg-surface px-4 pb-5 pt-4 text-ink shadow-float"
        onPointerDown={(e) => (swipe.current = e.clientX)}
        onPointerUp={(e) => {
          const dx = swipe.current == null ? 0 : e.clientX - swipe.current
          swipe.current = null
          if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1)
        }}
      >
        {title && <p className="px-2 pb-1 text-subhead font-semibold text-ink-2">{title}</p>}
        <div className="flex items-center gap-1 pb-2">
          <h2 className="min-w-0 flex-1 px-2 text-title2" aria-live="polite">
            {monthFmt.format(parseDay(first))}
          </h2>
          <IconButton label="Vorheriger Monat" variant="fill" onClick={() => go(-1)}>
            <IconChevronLeft size={20} />
          </IconButton>
          <IconButton label="Nächster Monat" variant="fill" onClick={() => go(1)}>
            <IconChevronRight size={20} />
          </IconButton>
        </div>
        <div className="grid grid-cols-7 pb-1 text-center text-footnote font-semibold text-ink-2" aria-hidden>
          {WEEKDAYS.map((w) => (
            <span key={w} className="py-1.5">
              {w}
            </span>
          ))}
        </div>
        <div key={first} className={cx('grid grid-cols-7 gap-y-1', move !== 0 && 'animate-fade')}>
          {days.map((d) => {
            const inMonth = d.slice(0, 7) === first.slice(0, 7)
            const selected = d === value
            const mark = marks?.get(d)
            const solid = isSolid(mark)
            return (
              <button
                key={d}
                type="button"
                aria-label={`${dayFmt.format(parseDay(d))}${mark ? `, ${MARK_TEXT[mark]}` : ''}`}
                aria-pressed={selected}
                aria-current={d === today ? 'date' : undefined}
                onClick={() => choose(d)}
                className="press relative mx-auto flex size-12 flex-col items-center justify-center rounded-full"
              >
                <span
                  className={cx(
                    'flex items-center justify-center rounded-full text-title3 tabular-nums',
                    mark ? cx('size-10', MARK_FILL[mark], !inMonth && 'opacity-45') : 'size-11',
                    mark && selected && 'ring-2 ring-ink ring-offset-2 ring-offset-[var(--surface)]',
                    !mark && selected ? 'bg-ink font-semibold text-page' : !solid && d === today ? 'font-semibold text-[var(--today-ink)]' : !solid && !inMonth && 'text-ink-3 opacity-60',
                  )}
                >
                  {parseDay(d).getDate()}
                </span>
                {marked?.has(d) && <span aria-hidden className={cx('absolute bottom-1.5 size-1 rounded-full', selected ? 'bg-page' : 'bg-ink-3')} />}
              </button>
            )
          })}
        </div>
        {marks && (
          <p aria-hidden className="mt-3 flex min-h-5 justify-center gap-4 text-footnote font-semibold text-ink-2">
            {LEGEND.filter((l) => days.some((d) => marks.get(d) === l.mark)).map((l) => (
              <span key={l.mark} className="flex items-center gap-1.5">
                <span className={cx('size-2.5 rounded-full', MARK_FILL[l.mark])} />
                {l.label}
              </span>
            ))}
          </p>
        )}
        <button type="button" onClick={() => choose(today)} className="press mt-3 flex min-h-12 w-full items-center justify-center rounded-full bg-fill text-headline">
          Heute
        </button>
      </div>
    </div>
  )
}
