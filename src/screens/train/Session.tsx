// The gym loop: each set starts with today's target, worked out from the workouts before
// (lib/progression.ts). A tick confirms it, and the rest timer starts on the tick. The screen stays awake while the workout runs and
// nothing covers it. Without background execution the timer is only audible while
// the app is open.

import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, type Exercise, type PlanExercise, type Session as SessionRow, type SetKind, type SetLog } from '../../db'
import { useNow, useSetting, useWakeLock } from '../../hooks'
import { count, fmtDuration } from '../../lib/format'
import { workingWeight, type NextTarget } from '../../lib/progression'
import { alternativesFor, SETS_PER_EXERCISE } from '../../lib/planner'
import { ASSISTED, defaultRepRange, defaultRestSec } from '../../lib/training'
import { alreadyWarm, nextWarmup, setupOf, suggestWarmups, WARMUP_REST_SEC, warmupKg, workSets, type WarmupSet } from '../../lib/warmup'
import {
  deleteSession,
  deleteSet,
  finishSession,
  getSetup,
  logSet,
  nextTargetFor,
  removeSet,
  renameSession,
  saveSetup,
  sessionPrescriptions,
  setSessionExercises,
  swapSessionExercise,
  switchSetKind,
  updateSet,
} from '../../store/training'
import { IconCheck, IconChevronDown, IconChevronRight, IconDots, IconPlus, IconRepeat, IconTrash, IconTrophy, IconX } from '../../ui/icons'
import { Button, cx, EmptyState, Group, IconButton, ListRow, NumberInput, Sheet, SwipeRow, TextInput } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { ExercisePicker } from './ExercisePicker'
import { ExerciseHistorySheet } from '../shared/ExerciseHistory'
import { ExerciseIcon } from '../shared/ExerciseIcon'
import { MotionIcon } from '../shared/ExerciseMotion'
import { ReorderSheet } from '../shared/ReorderSheet'
import { ProgressChip } from './ProgressChip'
import { SetKindButton, SetKindMenu, setName, type KindChoice } from './SetKind'

// ---- rest timer ----------------------------------------------------------------

interface Rest {
  endsAt: number
  total: number
}

let audio: AudioContext | null = null

/** iOS only lets a page make sound after a tap, so the audio context is unlocked on each tick. */
function unlockAudio() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
  } catch {
    audio = null
  }
}

function beep() {
  if (!audio) return
  const t = audio.currentTime
  for (const [i, f] of [880, 1175].entries()) {
    const o = audio.createOscillator()
    const g = audio.createGain()
    o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t + i * 0.22)
    g.gain.exponentialRampToValueAtTime(0.3, t + i * 0.22 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.22 + 0.18)
    o.connect(g).connect(audio.destination)
    o.start(t + i * 0.22)
    o.stop(t + i * 0.22 + 0.2)
  }
}

const restKey = (sessionId: string) => `fittrack.rest.${sessionId}`

function loadRest(sessionId: string): Rest | null {
  try {
    const r = JSON.parse(localStorage.getItem(restKey(sessionId)) ?? 'null') as Rest | null
    return r && r.endsAt > Date.now() ? r : null
  } catch {
    return null
  }
}

function saveRest(sessionId: string, r: Rest | null) {
  try {
    if (r) localStorage.setItem(restKey(sessionId), JSON.stringify(r))
    else localStorage.removeItem(restKey(sessionId))
  } catch {
    // storage may be unavailable; the timer still runs in memory
  }
}

/** The rest timer: a floating capsule with a countdown ring. */
function RestBar({ rest, onChange }: { rest: Rest | null; onChange: (r: Rest | null) => void }) {
  const now = useNow(250)
  const beeped = useRef(false)
  const remaining = rest ? Math.ceil((rest.endsAt - now) / 1000) : 0
  useEffect(() => {
    beeped.current = false
  }, [rest?.endsAt])
  useEffect(() => {
    if (!rest) return
    if (remaining <= 0 && !beeped.current) {
      beeped.current = true
      beep()
    }
    if (remaining <= -6) onChange(null)
  }, [remaining, rest, onChange])
  if (!rest) return null
  const done = remaining <= 0
  const frac = Math.max(0, Math.min(1, (rest.endsAt - now) / 1000 / rest.total))
  const r = 19
  const c = 2 * Math.PI * r
  const small = 'press flex size-11 shrink-0 items-center justify-center rounded-full text-subhead font-semibold'
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
      <div className={cx('animate-toast pointer-events-auto mx-auto flex max-w-md items-center gap-3 rounded-full p-2 shadow-float', done ? 'btn-accent' : 'bg-ink text-page')}>
        <svg width={44} height={44} viewBox="0 0 48 48" className="-rotate-90 shrink-0" aria-hidden>
          <circle cx={24} cy={24} r={r} fill="none" stroke="currentColor" strokeOpacity={0.18} strokeWidth={5} />
          <circle
            cx={24}
            cy={24}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - (done ? 1 : frac))}
            style={{ transition: 'stroke-dashoffset 250ms linear' }}
          />
        </svg>
        <div className="min-w-0 flex-1">
          <div className="text-footnote font-semibold opacity-70">{done ? 'Pause vorbei' : 'Pause'}</div>
          <div className="text-title2 leading-none tabular-nums">{done ? 'Los!' : fmtDuration(remaining)}</div>
        </div>
        {!done && (
          <>
            <button type="button" aria-label="15 Sekunden weniger" className={cx(small, 'bg-page/12')} onClick={() => onChange({ ...rest, endsAt: rest.endsAt - 15_000 })}>
              −15
            </button>
            <button type="button" aria-label="15 Sekunden mehr" className={cx(small, 'bg-page/12')} onClick={() => onChange({ endsAt: rest.endsAt + 15_000, total: rest.total + 15 })}>
              +15
            </button>
          </>
        )}
        <button
          type="button"
          aria-label={done ? 'Schließen' : 'Pause überspringen'}
          className={cx('press flex size-11 shrink-0 items-center justify-center rounded-full', done ? 'bg-black/10' : 'bg-page/18')}
          onClick={() => onChange(null)}
        >
          <IconX size={20} />
        </button>
      </div>
    </div>
  )
}

// ---- one exercise ----------------------------------------------------------------

/** A set that is not ticked yet. `load`: a warm-up weight nobody typed, which follows the working weight. */
interface Planned {
  weight: number | null
  reps: number | null
  load?: WarmupSet
}

type Rows = Record<SetKind, Planned[]>

const EMPTY_ROW: Planned = { weight: null, reps: null }

function ExerciseCard({
  ex,
  index,
  before,
  session,
  logged,
  prescription,
  partner,
  onRest,
  onMenu,
  onHistory,
}: {
  ex: Exercise
  index: number
  /** The exercises that come first in this workout: they warm up muscles as well. */
  before: readonly Exercise[]
  session: SessionRow
  logged: SetLog[]
  /** The plan's prescription when the workout was started from a plan or routine. */
  prescription?: PlanExercise
  /** Name of the superset partner. */
  partner?: string
  onRest: (sec: number) => void
  onMenu: () => void
  onHistory: () => void
}) {
  const toast = useToast()
  const restCompound = useSetting('restCompoundSec')
  const restIsolation = useSetting('restIsolationSec')
  const sets = prescription?.sets
  const repMin = prescription?.repMin
  const repMax = prescription?.repMax
  // undefined = still loading, null = first time with this exercise
  const target = useLiveQuery<NextTarget | null>(
    () => nextTargetFor(ex, sets != null && repMin != null && repMax != null ? { sets, repMin, repMax } : undefined, { excludeSessionId: session.id, today: session.date }),
    [ex, sets, repMin, repMax, session.id, session.date],
  )
  const setup = useLiveQuery(() => getSetup(ex.id), [ex.id])
  const range: readonly [number, number] = repMin != null && repMax != null ? [repMin, repMax] : defaultRepRange(ex)
  const seconds = ex.unit === 'seconds'
  const bodyweight = ex.equipment === 'bodyweight' || ex.equipment === 'band'
  const [planned, setPlanned] = useState<Rows | null>(null)
  const [choosing, setChoosing] = useState<KindChoice | null>(null)
  const closeChoice = useCallback(() => setChoosing(null), [])

  useEffect(() => {
    if (planned || target === undefined || setup === undefined) return
    const n = workSets(setup, sets) ?? SETS_PER_EXERCISE
    const work: Planned[] = target ? target.sets.map((s) => ({ weight: s.weightKg, reps: s.reps })) : Array.from({ length: n }, () => EMPTY_ROW)
    const warmups = setup?.warmups ?? suggestWarmups(ex, { sets: work.length, range, workKg: target ? workingWeight(target.sets) : bodyweight ? 0 : null, warm: alreadyWarm(ex, before) })
    setPlanned({ warmup: warmups.map((load) => ({ weight: null, reps: load.reps, load })), work })
    // the exercises before it only matter for the first suggestion
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, setup, planned, sets])

  const loggedAt = (kind: SetKind, i: number) => logged.find((s) => s.kind === kind && s.setIndex === i)
  const length = (kind: SetKind) => logged.reduce((n, s) => (s.kind === kind ? Math.max(n, s.setIndex + 1) : n), planned?.[kind].length ?? 0)
  const rowsOf = (kind: SetKind) =>
    Array.from({ length: length(kind) }, (_, index) => {
      const set = loggedAt(kind, index)
      const plan = planned?.[kind][index] ?? EMPTY_ROW
      return { kind, index, set, load: set ? undefined : plan.load, weight: set ? set.weightKg : plan.weight, reps: set ? set.reps : plan.reps }
    })
  const work = rowsOf('work')
  const workKgOf = (list: readonly Planned[]) => {
    const known = list.flatMap((r) => (r.weight != null ? [{ weightKg: r.weight, reps: r.reps ?? 0 }] : []))
    return known.length ? workingWeight(known) : bodyweight ? 0 : null
  }
  const workKg = workKgOf(work)
  const warmup = rowsOf('warmup').map((r) => (r.load ? { ...r, weight: warmupKg(r.load, workKg, ex) } : r))
  const rows = [...warmup, ...work]

  /** What the cards show right now as plain rows, so sets can be added, moved and removed. */
  const current = (): Rows => ({
    warmup: warmup.map(({ weight, reps, load }) => (load ? { weight: null, reps, load } : { weight, reps })),
    work: work.map(({ weight, reps }) => ({ weight, reps })),
  })

  /** The user turned sets into the other kind while the plan was as it is now. */
  const ownCount = setup?.sets != null && setup.planned === sets
  /** Keeps the setup for the next workouts. The number of hard sets only once the user chose kinds. */
  const keep = (next: Rows, kinds = false) => {
    if (next.warmup.some((r) => r.reps == null || (!r.load && r.weight == null && !bodyweight))) return
    const warmups = next.warmup.map((r): WarmupSet => ({ ...(r.load ?? { kg: r.weight ?? 0, of: workKgOf(next.work) || null }), reps: r.reps ?? 0 }))
    void saveSetup(ex.id, setupOf(warmups, kinds || ownCount ? next.work.length : (sets ?? 0), sets))
  }

  const setRow = (kind: SetKind, i: number, row: Planned) => {
    const next = current()
    while (next[kind].length <= i) next[kind].push(EMPTY_ROW)
    next[kind][i] = row
    setPlanned(next)
    return next
  }

  const tick = async (kind: SetKind, i: number) => {
    unlockAudio()
    const row = rows.find((r) => r.kind === kind && r.index === i)
    if (!row) return
    if (row.set) {
      setRow(kind, i, { weight: row.set.weightKg, reps: row.set.reps })
      await deleteSet(row.set.id)
      haptic()
      return
    }
    const weight = row.weight ?? (bodyweight ? 0 : null)
    if (weight == null || row.reps == null || row.reps <= 0) {
      toast({ message: seconds ? 'Erst Gewicht und Sekunden eintragen' : 'Erst Gewicht und Wiederholungen eintragen' })
      return
    }
    await logSet(session, ex.id, i, { weightKg: weight, reps: row.reps, kind })
    haptic('success')
    onRest(kind === 'warmup' ? WARMUP_REST_SEC : (prescription?.restSec ?? defaultRestSec(ex, restCompound, restIsolation)))
  }

  const edit = (kind: SetKind, i: number, patch: Partial<Planned>) => {
    const row = rows.find((r) => r.kind === kind && r.index === i)
    if (!row) return
    const weight = patch.weight !== undefined ? patch.weight : row.weight
    const reps = patch.reps !== undefined ? patch.reps : row.reps
    if (row.set && weight != null && reps != null && reps > 0) void updateSet(row.set, { weightKg: weight, reps })
    // a typed weight stays; new reps alone leave a suggested one to follow the working weight
    const next = setRow(kind, i, row.load && patch.weight === undefined ? { weight: null, reps, load: row.load } : { weight, reps })
    // a typed warm-up weight belongs to the working weight it was done with
    if (kind === 'warmup' || (setup && next.warmup.some((r) => !r.load))) keep(next)
  }

  const addSet = () => {
    const last = work.at(-1)
    const next = current()
    next.work.push(last ? { weight: last.weight, reps: last.reps } : EMPTY_ROW)
    setPlanned(next)
    if (ownCount) keep(next)
  }

  const warmupLoads = () => warmup.map((r): WarmupSet => ({ ...(r.load ?? { kg: r.weight, of: workKg || null }), reps: r.reps ?? 0 }))
  const newWarmup = (): Planned => {
    const load = nextWarmup(ex, warmupLoads(), workKg, work[0]?.reps ?? range[1])
    return { weight: null, reps: load.reps, load }
  }

  const addWarmup = () => {
    haptic()
    const next = current()
    next.warmup.push(newWarmup())
    setPlanned(next)
    keep(next)
  }

  const remove = async (kind: SetKind, i: number) => {
    if (kind === 'work' && work.length < 2) {
      toast({ message: 'Der letzte Satz bleibt. Die ganze Übung entfernst du über die drei Punkte.' })
      return
    }
    const before = current()
    const next = current()
    const [row] = next[kind].splice(i, 1)
    const kept = kind === 'warmup' || ownCount
    const undo = await removeSet(session.id, ex.id, kind, i)
    setPlanned(next)
    if (kept) keep(next)
    toast({
      message: `${setName(kind, i)} gelöscht`,
      action: {
        label: 'Rückgängig',
        onClick: async () => {
          await undo()
          setPlanned((cur) => cur && { ...cur, [kind]: [...cur[kind].slice(0, i), row, ...cur[kind].slice(i)] })
          if (kept) keep(before)
        },
      },
    })
  }

  const switchKind = async (kind: SetKind, i: number) => {
    const row = rows.find((r) => r.kind === kind && r.index === i)
    if (!row) return
    const next = current()
    next[kind].splice(i, 1)
    const own = { weight: row.weight, reps: row.reps }
    if (kind === 'work') {
      // the full weight is no warm-up: unless it was lifted or typed lighter, suggest one
      const lighter = !bodyweight && row.weight != null && workKg != null && row.weight < workKg
      next.warmup.push(row.set || lighter ? own : newWarmup())
      if (!next.work.length) next.work.push(own)
    } else {
      const first = next.work[0]
      next.work.unshift(row.load && first ? { weight: first.weight, reps: first.reps } : own)
    }
    await switchSetKind(session.id, ex.id, kind, i, warmup.length)
    setPlanned(next)
    keep(next, true)
  }

  return (
    <section className="card animate-rise p-4" style={{ '--i': index } as CSSProperties}>
      <div className="flex items-start gap-3">
        <MotionIcon ex={ex} size={56} />
        <div className="min-w-0 flex-1">
          <h2 className="text-title3 leading-snug">
            <button type="button" aria-label={`${ex.name}: Verlauf ansehen`} onClick={onHistory} className="press text-left">
              {ex.name}
              <IconChevronRight size={16} className="ml-0.5 inline-block align-[-2px] text-ink-3" />
            </button>
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-fill px-2.5 py-1 text-footnote font-semibold text-ink-2">
              {range[0]}–{range[1]} {seconds ? 's' : 'Wdh.'} · {prescription ? `${prescription.targetRir}` : '1–3'} in Reserve
            </span>
            {partner && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-footnote font-semibold text-page">
                <IconRepeat size={12} /> Superset · {partner}
              </span>
            )}
            {target && <ProgressChip target={target} seconds={seconds} assisted={ASSISTED.has(ex.id)} />}
          </div>
        </div>
        <IconButton label={`${ex.name}: Optionen`} className="-mr-2 -mt-2 text-ink-2" onClick={onMenu}>
          <IconDots size={20} />
        </IconButton>
      </div>

      <div className="mt-3 grid grid-cols-[2.75rem_1fr_1fr_3.25rem] items-center gap-2 px-1 text-footnote font-semibold text-ink-2">
        <span className="text-center">Satz</span>
        <span className="pl-1">{bodyweight ? '+ kg' : 'kg'}</span>
        <span className="pl-1">{seconds ? 'Sek.' : 'Wdh.'}</span>
        <span />
      </div>
      <div className="mt-1.5 space-y-1.5">
        {rows.map(({ kind, index: i, set, weight, reps }) => {
          const done = !!set
          const name = setName(kind, i)
          return (
            <SwipeRow
              key={`${kind}-${i}`}
              full
              className="rounded-2xl"
              actions={[{ label: 'Löschen', name: `${name} löschen`, icon: <IconTrash size={18} />, tone: 'danger', onClick: () => remove(kind, i) }]}
            >
              <div className={cx('grid grid-cols-[2.75rem_1fr_1fr_3.25rem] items-center gap-2 rounded-2xl p-1 transition-colors duration-300', done && 'bg-brand-soft')}>
                <SetKindButton kind={kind} index={i} done={done} onChoose={(at) => setChoosing({ kind, index: i, at })} />
                <NumberInput value={weight} ariaLabel={`${name} Gewicht`} placeholder={bodyweight ? '0' : '–'} onChange={(n) => edit(kind, i, { weight: n })} inputClassName="!min-h-12 text-headline" />
                <NumberInput
                  value={reps}
                  integer
                  ariaLabel={`${name} ${seconds ? 'Sekunden' : 'Wiederholungen'}`}
                  placeholder={String(range[1])}
                  onChange={(n) => edit(kind, i, { reps: n })}
                  inputClassName="!min-h-12 text-headline"
                />
                <button
                  type="button"
                  aria-label={done ? `${name} zurücknehmen` : `${name} erledigt`}
                  aria-pressed={done}
                  onClick={() => void tick(kind, i)}
                  className={cx('press flex size-12 items-center justify-center rounded-2xl transition-colors duration-200', done ? 'btn-accent animate-pop' : 'bg-fill text-ink-3')}
                >
                  <IconCheck size={26} />
                </button>
              </div>
            </SwipeRow>
          )
        })}
      </div>
      <div className="mt-3 flex items-center gap-1">
        <button type="button" aria-label="Satz hinzufügen" onClick={addSet} className="press flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-fill text-subhead font-semibold text-ink">
          <IconPlus size={18} /> Satz
        </button>
        <button type="button" onClick={addWarmup} className="press flex h-11 shrink-0 items-center gap-0.5 rounded-full px-2.5 text-footnote font-semibold text-ink-2">
          <IconPlus size={14} /> Aufwärmsatz
        </button>
      </div>

      <SetKindMenu choice={choosing} onClose={closeChoice} onPick={() => choosing && void switchKind(choosing.kind, choosing.index)} />
    </section>
  )
}

// ---- the screen ----------------------------------------------------------------

export default function Session() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  // null = not found; undefined = still loading
  const session = useLiveQuery(async () => (await db.sessions.get(id)) ?? null, [id])
  const sets = useLiveQuery(() => db.setLogs.where('sessionId').equals(id).toArray(), [id])
  const order = session?.exerciseIds.join('|') ?? ''
  // re-read only when the exercise order changes, not on every session update
  const exercises = useLiveQuery(async () => {
    const ids = order ? order.split('|') : []
    const rows = await db.exercises.bulkGet(ids)
    return rows.filter((e): e is Exercise => !!e)
  }, [order])
  const planDayId = session?.planDayId ?? null
  const prescriptions = useLiveQuery(async () => (planDayId ? db.planExercises.where('planDayId').equals(planDayId).toArray() : []), [planDayId])
  const now = useNow(1000)
  const [rest, setRestState] = useState<Rest | null>(() => loadRest(id))
  const [picker, setPicker] = useState<{ mode: 'add' } | { mode: 'swap'; id: string } | null>(null)
  /** The exercise whose menu is open, by id: positions shift when one is missing from the library. */
  const [menuId, setMenu] = useState<string | null>(null)
  const menuSetup = useLiveQuery(async () => (menuId ? await getSetup(menuId) : null), [menuId])
  /** Counted up when an exercise's warm-up sets go back to the suggestion, so its card starts afresh. */
  const [resets, setResets] = useState<Record<string, number>>({})
  const [history, setHistory] = useState<Exercise | null>(null)
  const closeHistory = useCallback(() => setHistory(null), [])
  const swapping = picker?.mode === 'swap'
  const library = useLiveQuery(async () => (swapping ? db.exercises.toArray() : null), [swapping])
  const [finishing, setFinishing] = useState(false)
  const [sorting, setSorting] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  useWakeLock(!!session && !session.endedAt)

  const setRest = useCallback(
    (r: Rest | null) => {
      setRestState(r)
      saveRest(id, r)
    },
    [id],
  )

  useEffect(() => {
    if (session?.endedAt) navigate(`/train/summary/${id}`, { replace: true })
  }, [session?.endedAt, id, navigate])

  if (session === undefined || !exercises || !sets || prescriptions === undefined) return null
  if (session === null) {
    return (
      <div className="p-6">
        <EmptyState title="Training nicht gefunden">
          <Button className="mt-4" onClick={() => navigate('/train')}>
            Zum Training
          </Button>
        </EmptyState>
      </div>
    )
  }

  const hardSets = sets.filter((s) => s.kind === 'work')
  const ids = session.exerciseIds
  const byRow = new Map(prescriptions.map((p) => [p.id, p]))
  const planned = sessionPrescriptions(session, prescriptions, new Map(exercises.map((e) => [e.id, e])))
  const partnerOf = (exId: string) => {
    const other = byRow.get(planned.get(exId)?.supersetWith ?? '')
    const otherId = other && ids.find((i) => i === other.exerciseId || session.swaps?.[i] === other.exerciseId)
    return otherId ? exercises.find((e) => e.id === otherId)?.name : undefined
  }

  const pick = async (ex: Exercise) => {
    if (!picker) return
    haptic()
    setPicker(null)
    if (picker.mode === 'add') {
      await setSessionExercises(session.id, [...ids, ex.id])
      return
    }
    const { dropped, undo } = await swapSessionExercise(session, picker.id, ex.id)
    if (dropped) toast({ message: `Getauscht, ${count(dropped, 'Satz', 'Sätze')} entfernt`, action: { label: 'Rückgängig', onClick: () => void undo() } })
  }

  const remove = async (exId: string) => {
    const removed = sets.filter((s) => s.exerciseId === exId)
    await db.transaction('rw', db.sessions, db.setLogs, async () => {
      await db.setLogs.bulkDelete(removed.map((s) => s.id))
      await setSessionExercises(session.id, ids.filter((i) => i !== exId))
    })
    setMenu(null)
    toast({
      message: 'Übung entfernt',
      action: {
        label: 'Rückgängig',
        onClick: async () => {
          await db.setLogs.bulkPut(removed)
          await setSessionExercises(session.id, ids)
        },
      },
    })
  }

  const suggestAgain = async (exId: string) => {
    await saveSetup(exId, null)
    setResets((r) => ({ ...r, [exId]: (r[exId] ?? 0) + 1 }))
    setMenu(null)
  }

  const finish = async () => {
    setRest(null)
    if (hardSets.length === 0) {
      await deleteSession(session.id)
      navigate('/train', { replace: true })
      return
    }
    await finishSession(session.id)
    haptic('success')
    navigate(`/train/summary/${session.id}`, { replace: true })
  }

  const menuEx = exercises.find((e) => e.id === menuId)
  const menuHasSets = sets.some((s) => s.exerciseId === menuId)
  const swapEx = picker?.mode === 'swap' ? exercises.find((e) => e.id === picker.id) : undefined

  return (
    <div className="relative mx-auto min-h-dvh max-w-xl pb-[calc(env(safe-area-inset-bottom)+8.5rem)]">
      <header className="sticky top-0 z-20 bg-page/75 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
        <div className="flex min-h-16 items-center gap-2">
          <IconButton label="Minimieren" variant="fill" onClick={() => navigate('/today')}>
            <IconChevronDown size={20} />
          </IconButton>
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setRenaming(session.name)}>
            <span className="block truncate text-headline">{session.name}</span>
            <span className="block text-subhead tabular-nums text-ink-2">{fmtDuration((now - new Date(session.startedAt).getTime()) / 1000)}</span>
          </button>
          <Button size="md" onClick={() => setFinishing(true)}>
            Beenden
          </Button>
        </div>
      </header>

      <main className="space-y-3 px-4 pt-3">
        {exercises.map((ex, index) => (
          <ExerciseCard
            key={`${ex.id} ${resets[ex.id] ?? 0}`}
            ex={ex}
            index={index}
            before={exercises.slice(0, index)}
            session={session}
            logged={sets.filter((s) => s.exerciseId === ex.id)}
            prescription={planned.get(ex.id)}
            partner={partnerOf(ex.id)}
            onRest={(sec) => setRest({ endsAt: Date.now() + sec * 1000, total: sec })}
            onMenu={() => setMenu(ex.id)}
            onHistory={() => setHistory(ex)}
          />
        ))}
        {exercises.length === 0 && (
          <EmptyState icon={<IconTrophy size={28} />} title="Erste Übung hinzufügen">
            Abhaken speichert einen Satz und startet die Pause. Ab dem zweiten Mal stehen Gewicht und Wiederholungen schon da.
          </EmptyState>
        )}
        <Button block size="lg" variant="secondary" onClick={() => setPicker({ mode: 'add' })}>
          <IconPlus size={20} /> Übung hinzufügen
        </Button>
      </main>

      <RestBar rest={rest} onChange={setRest} />

      <ExerciseHistorySheet ex={history} excludeSessionId={session.id} onClose={closeHistory} />

      <Sheet open={!!picker} onClose={() => setPicker(null)} title={picker?.mode === 'swap' ? 'Übung tauschen' : 'Übung hinzufügen'}>
        <ExercisePicker onPick={(e) => void pick(e)} exclude={ids} suggest={swapEx && library ? alternativesFor(swapEx, library).filter((e) => !ids.includes(e.id)) : undefined} />
      </Sheet>

      <Sheet open={!!menuEx} onClose={() => setMenu(null)} title={menuEx?.name}>
        {menuEx && (
          <Group>
            <ListRow
              title="Gegen andere Übung tauschen"
              subtitle={menuHasSets ? 'Abgehakte Sätze fallen weg' : undefined}
              onClick={() => {
                setPicker({ mode: 'swap', id: menuEx.id })
                setMenu(null)
              }}
            />
            <ListRow
              title="Verlauf ansehen"
              onClick={() => {
                setHistory(menuEx)
                setMenu(null)
              }}
            />
            {menuSetup && <ListRow title="Aufwärmsätze neu vorschlagen" subtitle="Statt der von dir eingestellten" onClick={() => void suggestAgain(menuEx.id)} />}
            {exercises.length > 1 && (
              <ListRow
                title="Neu anordnen"
                onClick={() => {
                  setSorting(true)
                  setMenu(null)
                }}
              />
            )}
            <ListRow title={menuHasSets ? 'Mit Sätzen entfernen' : 'Entfernen'} destructive onClick={() => void remove(menuEx.id)} />
          </Group>
        )}
      </Sheet>

      <ReorderSheet
        open={sorting}
        items={exercises.map((e) => ({ id: e.id, name: e.name, picture: <ExerciseIcon ex={e} size={44} /> }))}
        onOrder={(next) => void setSessionExercises(session.id, next)}
        onClose={() => setSorting(false)}
      />

      <Sheet
        open={finishing}
        onClose={() => setFinishing(false)}
        title={hardSets.length ? 'Training beenden?' : 'Training verwerfen?'}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setFinishing(false)}>
              Weiter
            </Button>
            <Button variant={hardSets.length ? 'primary' : 'danger'} size="lg" className="flex-1" onClick={() => void finish()}>
              {hardSets.length ? 'Beenden' : 'Verwerfen'}
            </Button>
          </div>
        }
      >
        <p className="pb-2 text-subhead text-ink-2">
          {hardSets.length
            ? `${count(hardSets.length, 'Satz', 'Sätze')} in ${count(new Set(hardSets.map((s) => s.exerciseId)).size, 'Übung', 'Übungen')}. Nicht abgehakte Sätze werden nicht gespeichert.`
            : `${sets.length ? 'Nur Aufwärmsätze sind' : 'Kein Satz ist'} abgehakt, es gibt also nichts zu speichern.`}
        </p>
      </Sheet>

      <Sheet
        open={renaming != null}
        onClose={() => setRenaming(null)}
        title="Name des Trainings"
        footer={
          <Button
            block
            size="lg"
            disabled={!renaming?.trim()}
            onClick={async () => {
              if (renaming?.trim()) await renameSession(session.id, renaming.trim())
              setRenaming(null)
            }}
          >
            Speichern
          </Button>
        }
      >
        <TextInput autoFocus value={renaming ?? ''} onChange={(e) => setRenaming(e.target.value)} />
      </Sheet>
    </div>
  )
}
