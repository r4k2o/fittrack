// The coming week: the plan carries on as it is. With less time the user picks the days
// and how long a session may take, for that week only; the plan itself does not change.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { count } from '../../lib/format'
import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../../lib/volume'
import type { WeekSlot } from '../../lib/weekplan'
import { setShortWeek, shortWeekFor, weekAhead, type WeekChoice } from '../../store/weekplan'
import { IconCheck, IconClock, IconTrain } from '../../ui/icons'
import { Button, CardTitle, cx, Group, ListRow, Segmented, Spinner, StickyFooter } from '../../ui/kit'
import { haptic } from '../../ui/motion'

/** The longest a session may take; 0 stands for as long as planned. */
const LIMITS = [30, 45, 0] as const

export function WeekAhead({ week, today, onDone }: { week: string; today: string; onDone: (plan?: { week: string; slots: WeekSlot[] }) => Promise<void> }) {
  const navigate = useNavigate()
  const saved = useLiveQuery(() => shortWeekFor(week, today), [week, today])
  // undefined until the user changes something: then what was saved shows
  const [edited, setEdited] = useState<WeekChoice | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const choice = edited === undefined ? (saved ?? null) : edited
  const data = useLiveQuery(async () => ({ ahead: await weekAhead(week, choice, today) }), [week, today, JSON.stringify(choice)])

  if (saved === undefined || !data)
    return (
      <div className="flex justify-center py-10 text-ink-2">
        <Spinner />
      </div>
    )
  const { ahead } = data
  if (!ahead)
    return (
      <>
        <Group>
          <ListRow icon={<IconTrain size={20} />} title="Trainingsplan erstellen" subtitle="Du hast noch keinen Plan" onClick={() => navigate('/train/plan/new')} />
        </Group>
        <StickyFooter>
          <Button block size="lg" onClick={() => void onDone()}>
            Abschließen
          </Button>
        </StickyFooter>
      </>
    )

  const toggle = (d: number) => {
    if (!choice) return
    const on = choice.weekdays.includes(d)
    if (on ? choice.weekdays.length === 1 : choice.weekdays.length >= ahead.open) return
    haptic()
    setEdited({ ...choice, weekdays: on ? choice.weekdays.filter((x) => x !== d) : [...choice.weekdays, d].sort((a, b) => a - b) })
  }

  const finish = async () => {
    setBusy(true)
    try {
      await setShortWeek(week, choice, today)
      await onDone({ week, slots: ahead.rows.flatMap((r) => (r.weekday != null ? [{ weekday: r.weekday, minutes: r.minutes }] : [])) })
    } finally {
      setBusy(false)
    }
  }

  const full = !!choice && choice.weekdays.length >= ahead.open
  return (
    <>
      <section className="grad-card grad-violet animate-rise p-5">
        <CardTitle onColor icon={<IconTrain size={18} />}>
          Deine Woche
        </CardTitle>
        <p className="mt-1 text-title1">{count(ahead.rows.length, 'Training', 'Trainings')}</p>
        <ul className="mt-3 divide-y divide-white/20">
          {ahead.rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-3">
              <span className="glass-on-color flex size-10 shrink-0 items-center justify-center rounded-full text-subhead font-semibold">
                {r.done ? <IconCheck size={18} /> : r.weekday != null ? WEEKDAY_SHORT[r.weekday] : '–'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-headline [overflow-wrap:anywhere]">{r.name}</span>
                <span className="block text-subhead text-white/85">
                  {r.done ? 'Erledigt' : `${r.minutes} Min · ${count(r.exercises, 'Übung', 'Übungen')}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {choice ? (
        <section className="card animate-rise mt-3 p-5">
          <CardTitle
            icon={<IconClock size={18} />}
            aside={
              <button type="button" className="press -my-2 -mr-2 rounded-full px-2 py-2 text-ink" onClick={() => setEdited(null)}>
                Wie geplant
              </button>
            }
          >
            Weniger Zeit
          </CardTitle>
          <div className="mt-3 grid grid-cols-7 gap-1.5" role="group" aria-label="Trainingstage">
            {WEEKDAY_SHORT.map((d, i) => {
              const on = choice.weekdays.includes(i)
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={WEEKDAY_LONG[i]}
                  disabled={!on && full}
                  onClick={() => toggle(i)}
                  className={cx('press flex aspect-square w-full items-center justify-center rounded-full text-subhead font-semibold disabled:opacity-40', on ? 'bg-ink text-page' : 'bg-fill text-ink')}
                >
                  {d}
                </button>
              )
            })}
          </div>
          <p className="mb-2 mt-5 text-subhead font-semibold text-ink-2">Pro Training höchstens</p>
          <Segmented
            value={choice.minutes ?? 0}
            options={LIMITS.map((m) => ({ value: m as number, label: m ? `${m} Min` : 'Wie geplant' }))}
            onChange={(m) => {
              haptic()
              setEdited({ ...choice, minutes: m || null })
            }}
          />
        </section>
      ) : (
        ahead.open > 0 && (
          <Group className="mt-3">
            <ListRow
              icon={<IconClock size={20} />}
              title="Weniger Zeit?"
              subtitle="Nur diese Woche kürzen"
              onClick={() => {
                haptic()
                setEdited({ weekdays: ahead.planned.length ? ahead.planned : [0, 2, 4, 1, 3, 5].slice(0, ahead.open).sort((a, b) => a - b), minutes: null })
              }}
            />
          </Group>
        )
      )}

      <StickyFooter>
        <Button block size="lg" disabled={busy} onClick={() => void finish()}>
          {busy ? <Spinner className="size-5" /> : choice ? 'Woche so übernehmen' : 'So weitermachen'}
        </Button>
      </StickyFooter>
    </>
  )
}
