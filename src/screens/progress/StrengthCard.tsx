// Training progress as one number: the strength index over twelve weeks, with its line.
// Tapping opens the change per muscle and per exercise, each with its history, and says how it is worked out.

import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, type Exercise } from '../../db'
import { useToday } from '../../hooks'
import { addDays, daysBetween, formatDate, weekStart } from '../../lib/dates'
import { count, fmt1 } from '../../lib/format'
import { STRENGTH_WEEKS, strengthTrend, type StrengthTrend } from '../../lib/strength'
import { GROUP_LABEL } from '../../lib/volume'
import { getActiveGoal } from '../../store/profile'
import { strengthState } from '../../store/progress'
import { IconAlert, IconCheckCircle, IconChevronRight, IconTrain, IconTrendUp } from '../../ui/icons'
import { CardTitle, Group, ListRow, Sheet } from '../../ui/kit'
import { ExerciseHistorySheet } from '../shared/ExerciseHistory'
import { ExerciseIcon } from '../shared/ExerciseIcon'
import { TimeChart } from './charts'

const round1 = (n: number) => Math.round(n * 10) / 10 + 0
const oneDigit = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const signed = (n: number) => `${round1(n) > 0 ? '+' : ''}${oneDigit.format(round1(n))} %`
const axis = (n: number) => `${n > 0 ? '+' : ''}${fmt1(n).replace(/,0$/, '')} %`

function verdict(trend: StrengthTrend, cutting: boolean): string {
  if (trend === 'up') return 'Du wirst stärker'
  if (trend === 'down') return 'Kraft lässt nach'
  return cutting ? 'Kraft gehalten trotz Diät' : 'Kraft gleich geblieben'
}

/** One bar per muscle on a shared scale; losses run left of the zero line. */
function GroupBars({ groups }: { groups: { group: keyof typeof GROUP_LABEL; change: number }[] }) {
  const max = Math.max(1, ...groups.map((g) => g.change))
  const min = Math.min(0, ...groups.map((g) => g.change))
  const span = max - min
  const zero = (-min / span) * 100
  return (
    <dl className="space-y-2.5">
      {[...groups]
        .sort((a, b) => b.change - a.change)
        .map(({ group, change }) => (
          <div key={group} className="grid grid-cols-[6rem_1fr_4.25rem] items-center gap-3 text-subhead">
            <dt className="font-semibold">{GROUP_LABEL[group]}</dt>
            <dd className="relative h-3.5" aria-hidden>
              <span className="absolute inset-y-[-3px] w-px bg-line" style={{ left: `${zero}%` }} />
              <span
                className={change >= 0 ? 'absolute inset-y-0 rounded-r-[4px] bg-train' : 'absolute inset-y-0 rounded-l-[4px] bg-ink-3'}
                style={{ left: `${change >= 0 ? zero : zero - (-change / span) * 100}%`, width: `${Math.max(0.8, (Math.abs(change) / span) * 100)}%` }}
              />
            </dd>
            <dd className="text-right font-semibold tabular-nums">{signed(change)}</dd>
          </div>
        ))}
    </dl>
  )
}

export function StrengthCard() {
  const today = useToday()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState<Exercise | null>(null)
  const closeHistory = useCallback(() => setHistory(null), [])
  const data = useLiveQuery(async () => ({ progress: await strengthState(today), cutting: (await getActiveGoal())?.type === 'cut' }), [today])
  const progress = data?.progress ?? null
  const lifts = useLiveQuery(async () => {
    const rows = await db.exercises.bulkGet(progress?.exercises.map((e) => e.id) ?? [])
    return rows.flatMap((ex, i) => (ex && progress ? [{ ex, change: progress.exercises[i].change }] : []))
  }, [progress])
  const series = useMemo(() => [{ label: 'Kraft', colorVar: '--train', points: progress?.points ?? [], mode: 'area' as const, endDot: true }], [progress])
  if (!data) return <div className="grad-card grad-violet h-[19rem] opacity-60" />

  if (!progress)
    return (
      <section className="grad-card grad-violet animate-rise p-5">
        <CardTitle onColor icon={<IconTrain size={18} />}>
          Kraftzuwachs
        </CardTitle>
        <p className="mt-1 text-title2">Noch zu früh</p>
        <p className="mt-1 text-subhead text-white/85">Sobald du eine Übung zum dritten Mal gemacht hast, siehst du hier, wie viel stärker du geworden bist.</p>
      </section>
    )

  const trend = strengthTrend(progress.recent)
  const first = progress.points[0].date
  const from = [first, addDays(weekStart(today), -7 * STRENGTH_WEEKS)].sort().at(-1)!
  const weeks = Math.max(1, Math.round(daysBetween(from, weekStart(today)) / 7))
  const span = `in ${count(weeks, 'Woche', 'Wochen')}`

  return (
    <div>
      <section className="grad-card grad-violet animate-rise p-5">
        <button type="button" aria-label="Kraftzuwachs nach Muskel und Übung ansehen" onClick={() => setOpen(true)} className="flex min-h-7 w-full items-center justify-between text-left text-subhead font-semibold text-white/85">
          <span className="flex items-center gap-1.5">
            <IconTrain size={18} /> Kraftzuwachs
          </span>
          <IconChevronRight size={18} />
        </button>
        <div className="mt-1 flex items-end justify-between gap-4">
          <p className="text-hero">
            {round1(progress.change) > 0 ? '+' : ''}
            {oneDigit.format(round1(progress.change))}
            <span className="ml-1 text-title3 tracking-normal text-white/85">%</span>
          </p>
          <p className="pb-0.5 text-right">
            <span className="block text-title3 tabular-nums">{signed(progress.recent)}</span>
            <span className="block text-subhead text-white/85">letzte 4 Wochen</span>
          </p>
        </div>
        <p className="mt-1 text-subhead text-white/85">
          {span}, Schnitt aus {count(progress.lifts, 'Übung', 'Übungen')}
        </p>
        <div className="-mx-1.5 mt-4">
          <TimeChart series={series} from={from} to={today} format={signed} axisFormat={axis} height={150} onColor label={`Kraft über alle Übungen seit ${formatDate(from)}: ${signed(progress.change)}`} />
        </div>
        <p className="glass-on-color mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-subhead font-semibold">
          {trend === 'up' ? <IconTrendUp size={16} /> : trend === 'down' ? <IconAlert size={16} /> : <IconCheckCircle size={16} />}
          {verdict(trend, data.cutting)}
        </p>

      </section>

      <Sheet open={open} onClose={() => setOpen(false)} title="Kraftzuwachs">
        <p className="mb-4 text-subhead text-ink-2">Veränderung {span}</p>
        <GroupBars groups={progress.groups} />
        {lifts && lifts.length > 0 && (
          <>
            <h3 className="mb-2 mt-6 text-title3">Übungen</h3>
            <Group className="!bg-fill !shadow-none">
              {lifts.map(({ ex, change }) => (
                <ListRow key={ex.id} picture={<ExerciseIcon ex={ex} />} title={ex.name} detail={<span className="tabular-nums">{signed(change)}</span>} onClick={() => setHistory(ex)} />
              ))}
            </Group>
          </>
        )}
        <div className="mt-5 rounded-2xl bg-fill p-4 text-subhead leading-snug text-ink-2">
          <p className="font-semibold text-ink">So wird gerechnet</p>
          <p className="mt-1">
            Aus jedem Training zählt der beste Satz pro Übung, Gewicht und Wiederholungen zusammen. Jede Übung wird nur mit sich selbst verglichen, die Kurve ist der Schnitt aller Übungen. Neue Übungen und ein
            neuer Plan verschieben sie nicht.
          </p>
          <p className="mt-2">Mehr Kraft über Monate ist das beste Zeichen für Muskelaufbau, das deine Trainingsdaten geben. Am Anfang steigt sie schneller als der Muskel, weil du die Bewegungen lernst.</p>
        </div>
      </Sheet>
      <ExerciseHistorySheet ex={history} onClose={closeHistory} onOpenSession={(id) => navigate(`/train/summary/${id}`)} />
    </div>
  )
}
