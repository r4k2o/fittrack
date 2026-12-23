// The workout card for any day: what is planned (with a gym/home switch), a workout in
// progress, a finished one, or the rest day. A soft gradient card with one action.

import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../../db'
import { useNow } from '../../hooks'
import { count, fmtMinutes } from '../../lib/format'
import { sessionStats } from '../../lib/training'
import { WEEKDAY_LONG } from '../../lib/volume'
import { planAnswers, setHomeFor, trainingDay, type PlanDayFull } from '../../store/plans'
import { activeSession } from '../../store/training'
import { IconCheck, IconChevronRight, IconHome, IconMoon, IconPlay, IconTrain } from '../../ui/icons'
import { cx, Segmented } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useStartWorkout } from './useStartWorkout'

type Tone = 'grad-violet' | 'grad-blue' | 'grad-green'

/** The card; with onOpen its whole surface is a button lying under the controls on it. */
function Shell({ tone, onOpen, openLabel, children }: { tone: Tone; onOpen?: () => void; openLabel?: string; children: ReactNode }) {
  return (
    <section className={cx('grad-card animate-rise w-full p-5', tone, onOpen && 'has-[>button:active]:scale-[0.985] transition-transform duration-200')}>
      {onOpen && <button type="button" aria-label={openLabel} onClick={onOpen} className="absolute inset-0 z-0" />}
      <div className="pointer-events-none relative z-10 [&_[data-tap]]:pointer-events-auto">{children}</div>
    </section>
  )
}

function Label({ icon, children, right }: { icon: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-2 text-[15px] font-semibold text-white/80">
      <span className="flex items-center gap-1.5">
        {icon}
        {children}
      </span>
      {right}
    </div>
  )
}

/** Name and one line below it on the left, the round play button on the right. */
function Main({ title, sub, play }: { title: ReactNode; sub?: ReactNode; play?: { label: string; onClick: () => void; disabled?: boolean } }) {
  return (
    <div className="mt-2 flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <h2 className="text-title1 [overflow-wrap:anywhere]">{title}</h2>
        {sub && <p className="mt-1 text-[17px] text-white/85">{sub}</p>}
      </div>
      {play && (
        <button
          type="button"
          data-tap
          aria-label={play.label}
          disabled={play.disabled}
          onClick={play.onClick}
          className="btn-on-color press flex size-[68px] shrink-0 items-center justify-center rounded-full shadow-[0_12px_26px_-12px_rgba(0,0,0,0.45)] disabled:opacity-60"
        >
          <IconPlay size={34} className="translate-x-px" />
        </button>
      )}
    </div>
  )
}

export function TrainingCard({ date, today, onOpen }: { date: string; today: string; onOpen?: (day: PlanDayFull) => void }) {
  const navigate = useNavigate()
  const now = useNow(30_000)
  const start = useStartWorkout()
  const active = useLiveQuery(async () => (await activeSession()) ?? null)
  const data = useLiveQuery(async () => {
    const day = await trainingDay(date, today)
    const stats = day.done.length ? sessionStats(await db.setLogs.where('sessionId').anyOf(day.done.map((s) => s.id)).toArray()) : null
    return { ...day, stats, date }
  }, [date, today])

  if (!data || active === undefined) return <div className="grad-card grad-violet h-[168px] opacity-60" />

  if (active && date === today) {
    const open = () => navigate(`/train/session/${active.id}`)
    return (
      <Shell tone="grad-violet" onOpen={open} openLabel={`${active.name} fortsetzen`}>
        <Label
          icon={
            <span className="relative mr-0.5 flex size-2.5">
              <span className="absolute inset-0 animate-ping rounded-full bg-white opacity-70" />
              <span className="relative size-2.5 rounded-full bg-white" />
            </span>
          }
        >
          Läuft
        </Label>
        <Main title={active.name} sub={fmtMinutes((now - new Date(active.startedAt).getTime()) / 1000)} play={{ label: 'Weiter trainieren', onClick: open }} />
      </Shell>
    )
  }

  if (data.due && data.preview) {
    const day = data.due
    const { rows, minutes } = data.preview
    // Without equipment there is nothing to switch to.
    const canSwitch = !data.missed && !!data.plan && planAnswers(data.plan.plan)?.equipment !== 'bodyweight'
    return (
      <Shell tone="grad-violet" onOpen={onOpen && (() => onOpen(day))} openLabel={`${day.name}: Übungen ansehen`}>
        <Label icon={<IconTrain size={18} />} right={onOpen && <IconChevronRight size={18} />}>
          {data.missed ? 'Verpasst' : 'Training'}
        </Label>
        <Main
          title={day.name}
          sub={`${minutes} Min · ${count(rows.length, 'Übung', 'Übungen')}`}
          play={date <= today ? { label: data.missed ? 'Training nachholen' : 'Training starten', onClick: () => void start(day, data.home), disabled: rows.length === 0 } : undefined}
        />
        {canSwitch && (
          <div data-tap className="mt-4 w-[200px]">
            <Segmented
              tone="glass"
              size="xs"
              value={data.home ? 'home' : 'gym'}
              onChange={(v) => {
                haptic()
                void setHomeFor(date, v === 'home', today)
              }}
              options={[
                { value: 'gym', label: 'Gym' },
                {
                  value: 'home',
                  label: (
                    <>
                      <IconHome size={14} /> Zuhause
                    </>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Shell>
    )
  }

  if (data.done.length) {
    const last = data.done[data.done.length - 1]
    const secs = data.done.reduce((n, s) => n + (new Date(s.endedAt ?? s.startedAt).getTime() - new Date(s.startedAt).getTime()) / 1000, 0)
    return (
      <Shell tone="grad-green" onOpen={() => navigate(`/train/summary/${last.id}`)} openLabel="Zusammenfassung ansehen">
        <Label icon={<IconCheck size={18} strokeWidth={2.6} />} right={<IconChevronRight size={18} />}>
          Erledigt
        </Label>
        <Main title={data.done.map((s) => s.name).join(', ')} sub={`${fmtMinutes(secs)} · ${count(data.stats?.workSets ?? 0, 'Satz', 'Sätze')}`} />
      </Shell>
    )
  }

  if (!data.plan)
    return (
      <Shell tone="grad-violet">
        <Label icon={<IconTrain size={18} />}>Training</Label>
        <Main title="Noch kein Plan" sub="Ein paar Fragen, dann steht deine Woche." />
        <button
          type="button"
          data-tap
          onClick={() => navigate('/train/plan/new')}
          className="btn-on-color press mt-5 flex min-h-[52px] w-full items-center justify-center rounded-full text-[17px] font-semibold shadow-[0_10px_24px_-12px_rgba(0,0,0,0.35)]"
        >
          Plan erstellen
        </button>
      </Shell>
    )

  const { next, catchUp } = data
  return (
    <Shell tone="grad-blue">
      <Label icon={<IconMoon size={18} />}>Training</Label>
      <Main
        title={date < today ? 'Kein Training' : 'Ruhetag'}
        sub={date >= today && next ? `Als Nächstes: ${next.name}${next.weekday != null ? ` am ${WEEKDAY_LONG[next.weekday]}` : ''}` : undefined}
      />
      {catchUp && (
        <div className="glass-on-color mt-5 flex items-center gap-3 rounded-[20px] py-2.5 pl-4 pr-2.5">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] text-white/80">{catchUp.weekday != null ? WEEKDAY_LONG[catchUp.weekday] : ''} verpasst</span>
            <span className="block truncate text-[17px] font-semibold">{catchUp.name}</span>
          </span>
          <button type="button" data-tap aria-label={`${catchUp.name} nachholen`} onClick={() => void start(catchUp, data.home)} className="btn-on-color press flex size-11 items-center justify-center rounded-full">
            <IconPlay size={17} className="translate-x-px" />
          </button>
        </div>
      )}
    </Shell>
  )
}
