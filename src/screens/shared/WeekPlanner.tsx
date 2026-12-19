// Plan a week: tap the days with time to train, give each its minutes, see the plan
// the generator builds from it, and take it over. A short week gets fewer or shorter
// sessions; the split follows the number of days and the calendar the chosen days.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { addDays, formatDayMonth, formatDayShort, weekStart } from '../../lib/dates'
import { count, fmtMinutes } from '../../lib/format'
import { DAY_MINUTES_OPTIONS, type GeneratedPlan } from '../../lib/planner'
import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../../lib/volume'
import { backToBack, cleanSlots, MAX_WEEK_DAYS, pickSpread, planWeekFor, REVIEW_WEEKDAY, totalMinutes, weekdayOf, type WeekSlot } from '../../lib/weekplan'
import { adoptWeekPlan, buildWeekPlan, slotsForWeek, undoWeekPlan } from '../../store/weekplan'
import { IconAlert, IconCalendar, IconCheck, IconClock, IconSparkle } from '../../ui/icons'
import { Button, cx, Notice, Segmented, Spinner } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'

const PRESETS: { label: string; hint: string; slots: WeekSlot[] }[] = [
  { label: 'Wenig Zeit', hint: '2 × 30 Min', slots: [{ weekday: 1, minutes: 30 }, { weekday: 4, minutes: 30 }] },
  { label: 'Normal', hint: '3 × 60 Min', slots: [0, 2, 4].map((weekday) => ({ weekday, minutes: 60 })) },
  { label: 'Viel Zeit', hint: '4 × 75 Min', slots: [0, 1, 3, 4].map((weekday) => ({ weekday, minutes: 75 })) },
]

export function WeekPlanner({
  today,
  week: fixedWeek,
  onAdopted,
  submitLabel,
}: {
  today: string
  /** The week to plan; without it the user chooses between this and next week. */
  week?: string
  onAdopted?: (week: string, slots: WeekSlot[]) => void
  submitLabel?: string
}) {
  const toast = useToast()
  const thisWeek = weekStart(today)
  const nextWeek = addDays(thisWeek, 7)
  const todayIdx = weekdayOf(today)
  const [chosenWeek, setChosenWeek] = useState<string>(fixedWeek ?? planWeekFor(today))
  const week = fixedWeek ?? chosenWeek
  const isThisWeek = week === thisWeek
  const past = (d: number) => isThisWeek && d < todayIdx

  const initial = useLiveQuery(() => slotsForWeek(week, today), [week, today])
  const [slots, setSlots] = useState<WeekSlot[] | null>(null)
  useEffect(() => {
    if (initial) setSlots(cleanSlots(initial.filter((s) => !(isThisWeek && s.weekday < todayIdx))))
  }, [initial, isThisWeek, todayIdx])

  const [preview, setPreview] = useState<{ key: string; plan: GeneratedPlan } | null>(null)
  const [busy, setBusy] = useState(false)
  const key = JSON.stringify(slots)
  useEffect(() => {
    if (!slots || slots.length === 0) return
    let live = true
    const t = window.setTimeout(() => {
      void buildWeekPlan(slots, today).then((plan) => live && setPreview({ key, plan }))
    }, 150)
    return () => {
      live = false
      window.clearTimeout(t)
    }
  }, [key, slots, today])

  const byDay = useMemo(() => new Map((slots ?? []).map((s) => [s.weekday, s.minutes])), [slots])
  const total = totalMinutes(slots ?? [])
  const adjacent = backToBack(slots ?? [])
  const full = (slots?.length ?? 0) >= MAX_WEEK_DAYS
  const plan = preview?.key === key ? preview.plan : null
  const dropped = plan && slots ? slots.filter((s) => !plan.days.some((d) => d.weekday === s.weekday)) : []

  /** A preset on the days still ahead: spread as far apart as they allow. */
  const presetFor = (preset: WeekSlot[]): WeekSlot[] => {
    if (!isThisWeek || preset.every((x) => !past(x.weekday))) return cleanSlots(preset)
    const ahead = [0, 1, 2, 3, 4, 5, 6].filter((d) => !past(d)).map((weekday) => ({ weekday, minutes: preset[0].minutes }))
    return pickSpread(ahead, Math.min(preset.length, ahead.length))
  }

  const toggle = (d: number) => {
    if (past(d)) return
    haptic()
    setSlots((cur) => {
      const list = cur ?? []
      if (list.some((s) => s.weekday === d)) return list.filter((s) => s.weekday !== d)
      if (list.length >= MAX_WEEK_DAYS) return list
      const last = list.at(-1)?.minutes ?? 60
      return cleanSlots([...list, { weekday: d, minutes: last }])
    })
  }
  const setMinutes = (d: number, m: number) => {
    haptic()
    setSlots((cur) => (cur ?? []).map((s) => (s.weekday === d ? { ...s, minutes: m } : s)))
  }

  const adopt = async () => {
    if (!slots?.length) return
    setBusy(true)
    try {
      const gen = plan ?? (await buildWeekPlan(slots, today))
      const undo = await adoptWeekPlan(gen, week, today)
      haptic('success')
      toast({
        message: isThisWeek ? 'Plan gilt ab sofort, der Kalender ist angepasst' : `Plan ab ${formatDayShort(week)} steht, der Kalender ist angepasst`,
        action: { label: 'Rückgängig', onClick: () => void undoWeekPlan(undo) },
      })
      onAdopted?.(week, slots)
    } finally {
      setBusy(false)
    }
  }

  if (!slots) return <div className="flex justify-center py-10 text-ink-2"><Spinner /></div>

  return (
    <div>
      {/* On Sunday only today is left of this week, so the choice is next week. */}
      {!fixedWeek && todayIdx !== REVIEW_WEEKDAY && (
        <Segmented
          size="sm"
          className="mb-3"
          value={chosenWeek}
          onChange={(w) => {
            haptic()
            setChosenWeek(w)
            setPreview(null)
          }}
          options={[
            { value: thisWeek, label: 'Rest dieser Woche' },
            { value: nextWeek, label: 'Nächste Woche' },
          ]}
        />
      )}

      <p className="mb-2 px-1 text-[15px] text-ink-2">
        {formatDayShort(week)} bis {formatDayShort(addDays(week, 6))} · Tippe die Tage an, an denen du Zeit hast, und wähle, wie lange.
      </p>

      <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              haptic()
              setSlots(presetFor(p.slots))
            }}
            className="card press shrink-0 !rounded-[16px] px-3.5 py-2 text-left"
          >
            <span className="block text-[15px] font-semibold">{p.label}</span>
            <span className="block text-[13px] text-ink-2">{p.hint}</span>
          </button>
        ))}
      </div>

      <div className="card divide-y divide-line overflow-hidden">
        {WEEKDAY_LONG.map((name, d) => {
          const on = byDay.has(d)
          const date = addDays(week, d)
          const off = past(d)
          const isDropped = dropped.some((s) => s.weekday === d)
          return (
            <div key={name} className={cx('transition-colors', on && 'bg-[color-mix(in_srgb,var(--train)_7%,transparent)]', off && 'opacity-40')}>
              <button
                type="button"
                disabled={off || (!on && full)}
                aria-pressed={on}
                onClick={() => toggle(d)}
                className="press-row flex min-h-[58px] w-full items-center gap-3 px-4 text-left disabled:cursor-not-allowed"
              >
                <span
                  className={cx(
                    'flex size-10 shrink-0 items-center justify-center rounded-full text-[15px] font-bold transition-all',
                    on ? 'scale-105 text-white shadow-[0_6px_16px_-6px_var(--violet-shadow)] [background:var(--violet-base)]' : 'bg-fill text-ink-2',
                  )}
                >
                  {on ? <IconCheck size={18} strokeWidth={3} /> : WEEKDAY_SHORT[d]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold">{name}</span>
                  <span className="block text-[13px] text-ink-2">
                    {formatDayMonth(date)}
                    {off ? ' · vorbei' : on ? (isDropped ? ' · passt nicht in den Plan' : ` · ${byDay.get(d)} Min`) : ' · Ruhetag'}
                  </span>
                </span>
                {on && plan && !isDropped && (
                  <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[13px] font-semibold text-ink-2">{plan.days.find((x) => x.weekday === d)?.name}</span>
                )}
              </button>
              {on && (
                <div className="animate-fade grid grid-cols-6 gap-1.5 pb-3 pl-[4.25rem] pr-4" role="group" aria-label={`${name}: Minuten`}>
                  {DAY_MINUTES_OPTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={byDay.get(d) === m}
                      aria-label={`${m} Minuten`}
                      onClick={() => setMinutes(d, m)}
                      className={cx(
                        'press min-h-10 rounded-[12px] text-[15px] font-semibold tabular-nums',
                        byDay.get(d) === m ? 'text-white [background:var(--violet-base)]' : 'bg-surface text-ink ring-1 ring-line',
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="mt-3 flex items-center gap-3 rounded-[20px] bg-fill px-4 py-3">
        <IconClock size={20} className="shrink-0 text-ink-2" />
        <p className="text-[15px]">
          <b>{count(slots.length, 'Einheit', 'Einheiten')}</b>
          {slots.length > 0 && <> · {fmtMinutes(total * 60)} Training in der Woche</>}
          {full && <span className="block text-[13px] text-ink-2">Ein Ruhetag bleibt immer frei.</span>}
        </p>
      </div>

      {adjacent.length > 0 && slots.length <= 3 && (
        <Notice tone="warn" className="mt-3">
          {adjacent.map(([a, b]) => `${WEEKDAY_SHORT[a]} und ${WEEKDAY_SHORT[b]}`).join(', ')} liegen direkt hintereinander. Bei wenigen Tagen trainiert jede Einheit den ganzen Körper: wenn es geht, einen Tag Pause dazwischen.
        </Notice>
      )}

      {slots.length === 0 ? (
        <Notice className="mt-3">Wähle mindestens einen Tag. Eine Woche ganz ohne Training musst du nicht planen: Der Plan wartet einfach.</Notice>
      ) : (
        <div className="card mt-4 !p-4">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-ink-2">
            <IconSparkle size={17} className="text-train" /> Dein Plan für die Woche
          </p>
          {!plan ? (
            <div className="flex justify-center py-6 text-ink-2">
              <Spinner className="size-5" />
            </div>
          ) : (
            <>
              <p className="mt-1 text-title3">{plan.name}</p>
              <div className="mt-2 divide-y divide-line">
                {plan.days.map((d) => (
                  <div key={d.name + d.weekday} className="flex items-center gap-3 py-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-fill text-[13px] font-bold">{WEEKDAY_SHORT[d.weekday]}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{d.name}</span>
                      <span className="block text-[13px] text-ink-2">
                        {count(d.exercises.length, 'Übung', 'Übungen')} · {count(d.exercises.reduce((n, x) => n + x.sets, 0), 'Satz', 'Sätze')}
                      </span>
                    </span>
                    <span className="shrink-0 text-[15px] font-semibold tabular-nums">ca. {d.minutes} Min</span>
                  </div>
                ))}
              </div>
              {plan.notes.filter((n) => n.kind === 'shortfall' || n.kind === 'cut').length > 0 && (
                <div className="mt-2 rounded-[16px] bg-warn-soft px-3 py-2.5 text-[13px] leading-snug text-warn-ink">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <IconAlert size={14} /> Was nicht ganz in die Zeit passt
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {plan.notes
                      .filter((n) => n.kind === 'shortfall' || n.kind === 'cut')
                      .slice(0, 3)
                      .map((n) => (
                        <li key={n.text}>{n.text}</li>
                      ))}
                  </ul>
                </div>
              )}
              <p className="mt-2 text-[13px] text-ink-3">Deine bisherigen Übungen bleiben, wo sie passen, damit die Steigerung weiterläuft. Der Plan gilt, bis du wieder planst.</p>
            </>
          )}
        </div>
      )}

      <Button block size="lg" className="mt-4" disabled={!slots.length || busy} onClick={() => void adopt()}>
        {busy ? <Spinner className="size-5" /> : <><IconCalendar size={20} /> {submitLabel ?? (isThisWeek ? 'Plan ab heute übernehmen' : 'Plan für die Woche übernehmen')}</>}
      </Button>
    </div>
  )
}
