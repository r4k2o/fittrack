// The workout card: what is due today (with a gym/home switch), a workout in progress,
// today's finished one, or the rest day. A soft gradient card, white type, one action.

import { useLiveQuery } from 'dexie-react-hooks'
import type { CSSProperties, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../../db'
import { useNow } from '../../hooks'
import { addDays, weekStart } from '../../lib/dates'
import { count, fmtDuration, fmtInt, fmtMinutes } from '../../lib/format'
import { sessionStats } from '../../lib/training'
import { WEEKDAY_LONG } from '../../lib/volume'
import { activePlan, dayPreview, deloadActive, homeOn, planWeek, setHomeFor, startPlanDay, upcomingPlan, type PlanDayFull } from '../../store/plans'
import { activeSession, startSession } from '../../store/training'
import { IconCheck, IconChevronRight, IconHome, IconMoon, IconPlay, IconTrain } from '../../ui/icons'
import { cx, Segmented } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'

const repsText = (r: { repMin: number; repMax: number; unit?: string }) => (r.unit === 'seconds' ? `${r.repMin}–${r.repMax} s` : r.repMin === r.repMax ? `${r.repMin}` : `${r.repMin}–${r.repMax}`)

type Tone = 'grad-violet' | 'grad-blue' | 'grad-green'

function Shell({ tone, onClick, children, style }: { tone: Tone; onClick?: () => void; children: ReactNode; style?: CSSProperties }) {
  const cls = cx('grad-card animate-rise block w-full p-5 text-left', tone)
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(cls, 'press')} style={style}>
      {children}
    </button>
  ) : (
    <section className={cls} style={style}>
      {children}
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

/** A white action on a gradient card; its label takes the card's deep colour. */
function CardButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className="btn-on-color press mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-[17px] font-semibold shadow-[0_10px_24px_-12px_rgba(0,0,0,0.35)] disabled:opacity-60"
    >
      {children}
    </button>
  )
}

export function TrainingCard({ today }: { today: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const now = useNow(30_000)
  const active = useLiveQuery(async () => (await activeSession()) ?? null)
  const data = useLiveQuery(async () => {
    const monday = weekStart(today)
    const [plan, upcoming, sessions, home, deload] = await Promise.all([activePlan(today), upcomingPlan(today), db.sessions.where('date').between(monday, addDays(monday, 6), true, true).toArray(), homeOn(today), deloadActive(today)])
    const finished = sessions.filter((s) => !!s.endedAt)
    const week = plan ? planWeek(plan, finished, today) : null
    // Plan days without weekdays have no rest days: the next one is always due.
    const flexible = !!week && week.length > 0 && week.every((w) => w.day.weekday == null)
    const due = week?.find((w) => w.status === 'today') ?? (flexible ? (week?.find((w) => w.status === 'next') ?? null) : null)
    const preview = due ? await dayPreview(due.day, { home, deload }) : null
    const doneToday = finished.filter((s) => s.date === today)
    const doneStats = doneToday.length ? sessionStats(await db.setLogs.where('sessionId').anyOf(doneToday.map((s) => s.id)).toArray()) : null
    const later = week?.find((w) => w.date && w.date > today && w.status !== 'done')?.day
    // After this week's last session, the next one comes from next week's plan when one is built.
    const firstDay = (upcoming ?? plan)?.days.filter((d) => d.weekday != null).sort((a, b) => (a.weekday ?? 0) - (b.weekday ?? 0))[0]
    const missed = week?.find((w) => w.date && w.date < today && w.status !== 'done') ?? null
    return { plan, week, due, preview, home, deload, doneToday, doneStats, next: later ?? firstDay ?? null, missed }
  }, [today])

  if (!data || active === undefined) return <div className="grad-card grad-violet h-80 opacity-60" />

  const start = async (day: PlanDayFull | null, home = data.home) => {
    haptic()
    if (active) {
      navigate(`/train/session/${active.id}`)
      return
    }
    const s = day ? await startPlanDay(day, { home }) : await startSession('Training')
    navigate(`/train/session/${s.id}`)
  }

  const switchHome = async (home: boolean) => {
    haptic()
    const { planWasHome } = await setHomeFor(today, home)
    if (!home && planWasHome)
      toast({
        message: 'Ganzer Plan wieder im Gym',
        action: { label: 'Rückgängig', onClick: () => void db.settings.put({ key: 'homeMode', value: true, updatedAt: new Date().toISOString() }) },
      })
  }

  if (active)
    return (
      <Shell tone="grad-violet" onClick={() => navigate(`/train/session/${active.id}`)}>
        <Label
          icon={
            <span className="relative mr-0.5 flex size-2.5">
              <span className="absolute inset-0 animate-ping rounded-full bg-white opacity-70" />
              <span className="relative size-2.5 rounded-full bg-white" />
            </span>
          }
          right={<span className="tabular-nums">{fmtDuration((now - new Date(active.startedAt).getTime()) / 1000)}</span>}
        >
          Läuft
        </Label>
        <h2 className="mt-2 text-title1">{active.name}</h2>
        <CardButton onClick={() => navigate(`/train/session/${active.id}`)}>
          <IconPlay size={16} /> Weiter trainieren
        </CardButton>
      </Shell>
    )

  if (data.due && data.preview) {
    const { day } = data.due
    const { rows, minutes, dropped } = data.preview
    const shown = rows.slice(0, 4)
    return (
      <Shell tone="grad-violet">
        <Label icon={<IconTrain size={18} />} right={data.due.status === 'today' ? 'Heute' : 'Als Nächstes'}>
          Training
        </Label>
        <h2 className="mt-2 text-title1">{day.name}</h2>
        <p className="mt-1 text-[17px] text-white/85">
          {count(rows.length, 'Übung', 'Übungen')} · ca. {minutes} Min{data.deload ? ' · leichtere Woche' : ''}
        </p>
        <Segmented
          tone="glass"
          className="mt-5"
          value={data.home ? 'home' : 'gym'}
          onChange={(v) => void switchHome(v === 'home')}
          options={[
            { value: 'gym', label: 'Gym' },
            {
              value: 'home',
              label: (
                <>
                  <IconHome size={16} /> Zuhause
                </>
              ),
            },
          ]}
        />
        <ul key={data.home ? 'home' : 'gym'} className="mt-4 space-y-3">
          {shown.map((r, i) => (
            <li key={r.id} className="animate-in flex items-baseline justify-between gap-3" style={{ animationDelay: `${i * 35}ms` }}>
              <span className="min-w-0">
                <span className="block truncate text-[17px] font-medium">{r.name}</span>
                {r.replaces && <span className="block truncate text-[15px] text-white/70">statt {r.replaces}</span>}
              </span>
              <span className="shrink-0 text-[17px] tabular-nums text-white/80">
                {r.sets} × {repsText(r)}
              </span>
            </li>
          ))}
        </ul>
        {rows.length > shown.length && <p className="mt-3 text-[15px] text-white/75">+ {count(rows.length - shown.length, 'weitere Übung', 'weitere Übungen')}</p>}
        {dropped.length > 0 && <p className="mt-2 text-[15px] text-white/75">Zuhause ohne Ersatz: {dropped.join(', ')}</p>}
        <CardButton disabled={rows.length === 0} onClick={() => void start(day)}>
          <IconPlay size={16} /> Training starten
        </CardButton>
      </Shell>
    )
  }

  if (data.doneToday.length) {
    const last = data.doneToday[data.doneToday.length - 1]
    const secs = data.doneToday.reduce((n, s) => n + (new Date(s.endedAt ?? s.startedAt).getTime() - new Date(s.startedAt).getTime()) / 1000, 0)
    return (
      <Shell tone="grad-green" onClick={() => navigate(`/train/summary/${last.id}`)}>
        <Label icon={<IconCheck size={18} strokeWidth={2.6} />} right={<IconChevronRight size={18} />}>
          Erledigt
        </Label>
        <h2 className="mt-2 text-title1">{data.doneToday.map((s) => s.name).join(', ')}</h2>
        <p className="mt-1 text-[17px] text-white/85">
          {fmtMinutes(secs)} · {count(data.doneStats?.workSets ?? 0, 'Satz', 'Sätze')}
          {data.doneStats?.volumeKg ? ` · ${fmtInt(data.doneStats.volumeKg)} kg` : ''}
        </p>
      </Shell>
    )
  }

  if (!data.plan)
    return (
      <Shell tone="grad-violet">
        <Label icon={<IconTrain size={18} />}>Training</Label>
        <h2 className="mt-2 text-title1">Noch kein Plan</h2>
        <p className="mt-1 text-[17px] text-white/85">Ein paar Fragen, dann steht deine Trainingswoche.</p>
        <CardButton onClick={() => navigate('/train/plan/new')}>Plan erstellen</CardButton>
        <button type="button" onClick={() => void start(null)} className="glass-on-color press mt-2.5 flex min-h-[52px] w-full items-center justify-center rounded-full text-[17px] font-semibold">
          Freies Training
        </button>
      </Shell>
    )

  const next = data.next
  const missed = data.missed
  const allDone = !!data.week?.length && data.week.every((w) => w.status === 'done')
  return (
    <Shell tone="grad-blue">
      <Label icon={<IconMoon size={18} />}>Training</Label>
      <h2 className="mt-2 text-title1">Ruhetag</h2>
      {allDone && <p className="mt-1 text-[17px] text-white/85">Alle Einheiten dieser Woche erledigt.</p>}
      {next && (
        <p className="mt-1 text-[17px] text-white/85">
          Nächstes Training
          <span className="block font-semibold text-white">
            {next.weekday != null ? `${WEEKDAY_LONG[next.weekday]} · ` : ''}
            {next.name}
          </span>
        </p>
      )}
      {missed && (
        <div className="glass-on-color mt-5 flex items-center gap-3 rounded-[20px] py-3 pl-4 pr-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] text-white/80">{missed.day.weekday != null ? WEEKDAY_LONG[missed.day.weekday] : ''} verpasst</span>
            <span className="block truncate text-[17px] font-semibold">{missed.day.name}</span>
          </span>
          <button type="button" onClick={() => void start(missed.day)} className="btn-on-color press min-h-10 rounded-full px-4 text-[15px] font-semibold">
            Nachholen
          </button>
        </div>
      )}
    </Shell>
  )
}
