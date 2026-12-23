// The gym loop: each set starts with today's target, worked out from the workouts before
// (lib/progression.ts). A tick confirms it, and the rest timer starts on the tick. The screen stays awake while the workout runs and
// nothing covers it. Without background execution the timer is only audible while
// the app is open.

import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, type Exercise, type PlanExercise, type Session as SessionRow, type SetLog } from '../../db'
import { useNow, useSetting, useWakeLock } from '../../hooks'
import { count, fmtDuration } from '../../lib/format'
import type { NextTarget } from '../../lib/progression'
import { alternativesFor, SETS_PER_EXERCISE } from '../../lib/planner'
import { ASSISTED, defaultRepRange, defaultRestSec } from '../../lib/training'
import {
  deleteSession,
  deleteSet,
  finishSession,
  logSet,
  nextTargetFor,
  renameSession,
  sessionPrescriptions,
  setSessionExercises,
  swapSessionExercise,
  updateSet,
} from '../../store/training'
import { IconCheck, IconChevronDown, IconDots, IconPlus, IconRepeat, IconTrash, IconTrophy, IconX } from '../../ui/icons'
import { Button, cx, EmptyState, Group, IconButton, ListRow, NumberInput, Sheet, TextInput } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { ExercisePicker } from './ExercisePicker'
import { ExerciseIcon } from '../shared/ExerciseIcon'
import { ProgressChip } from './ProgressChip'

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

interface Planned {
  weight: number | null
  reps: number | null
}

function ExerciseCard({
  ex,
  index,
  session,
  logged,
  prescription,
  partner,
  onRest,
  onMenu,
}: {
  ex: Exercise
  index: number
  session: SessionRow
  logged: SetLog[]
  /** The plan's prescription when the workout was started from a plan or routine. */
  prescription?: PlanExercise
  /** Name of the superset partner. */
  partner?: string
  onRest: (sec: number) => void
  onMenu: () => void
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
  const range: readonly [number, number] = repMin != null && repMax != null ? [repMin, repMax] : defaultRepRange(ex)
  const seconds = ex.unit === 'seconds'
  const [planned, setPlanned] = useState<Planned[] | null>(null)

  useEffect(() => {
    if (planned || target === undefined) return
    setPlanned(target ? target.sets.map((s) => ({ weight: s.weightKg, reps: s.reps })) : Array.from({ length: sets ?? SETS_PER_EXERCISE }, () => ({ weight: null, reps: null })))
  }, [target, planned, sets])

  const byIndex = new Map(logged.map((s) => [s.setIndex, s]))
  const rowCount = Math.max(planned?.length ?? 0, logged.length ? Math.max(...logged.map((s) => s.setIndex)) + 1 : 0)
  const rows = Array.from({ length: rowCount }, (_, i) => ({ i, set: byIndex.get(i), plan: planned?.[i] ?? { weight: null, reps: null } }))
  const bodyweight = ex.equipment === 'bodyweight' || ex.equipment === 'band'

  const setPlan = (i: number, patch: Partial<Planned>) =>
    setPlanned((cur) => {
      const next = [...(cur ?? [])]
      while (next.length <= i) next.push({ weight: null, reps: null })
      next[i] = { ...next[i], ...patch }
      return next
    })

  const tick = async (i: number) => {
    unlockAudio()
    const existing = byIndex.get(i)
    if (existing) {
      setPlan(i, { weight: existing.weightKg, reps: existing.reps })
      await deleteSet(existing.id)
      haptic()
      return
    }
    const p = planned?.[i]
    const weight = p?.weight ?? (bodyweight ? 0 : null)
    if (weight == null || p?.reps == null || p.reps <= 0) {
      toast({ message: seconds ? 'Erst Gewicht und Sekunden eintragen' : 'Erst Gewicht und Wiederholungen eintragen' })
      return
    }
    await logSet(session, ex.id, i, { weightKg: weight, reps: p.reps })
    haptic('success')
    onRest(prescription?.restSec ?? defaultRestSec(ex, restCompound, restIsolation))
  }

  const edit = (i: number, patch: Partial<Planned>) => {
    const s = byIndex.get(i)
    if (s) {
      const weight = patch.weight !== undefined ? patch.weight : s.weightKg
      const reps = patch.reps !== undefined ? patch.reps : s.reps
      if (weight != null && reps != null && reps > 0) void updateSet(s, { weightKg: weight, reps })
    }
    setPlan(i, patch)
  }

  const addSet = () => {
    const lastRow = rows.at(-1)
    const from = lastRow?.set ? { weight: lastRow.set.weightKg, reps: lastRow.set.reps } : (lastRow?.plan ?? { weight: null, reps: null })
    setPlanned((cur) => {
      const next = [...(cur ?? [])]
      while (next.length < rowCount) next.push({ weight: null, reps: null })
      next.push({ ...from })
      return next
    })
  }

  const removeSet = () => {
    const lastRow = rows.at(-1)
    if (!lastRow || lastRow.set) return
    setPlanned((cur) => (cur ?? []).slice(0, rowCount - 1))
  }

  return (
    <section className="card animate-rise p-4" style={{ '--i': index } as CSSProperties}>
      <div className="flex items-start gap-3">
        <ExerciseIcon ex={ex} size={56} />
        <div className="min-w-0 flex-1">
          <h2 className="text-title3 leading-snug">{ex.name}</h2>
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

      <div className="mt-3 grid grid-cols-[2rem_1fr_1fr_3.25rem] items-center gap-2 px-1 text-footnote font-semibold text-ink-2">
        <span className="text-center">Satz</span>
        <span className="pl-1">{bodyweight ? '+ kg' : 'kg'}</span>
        <span className="pl-1">{seconds ? 'Sek.' : 'Wdh.'}</span>
        <span />
      </div>
      <div className="mt-1.5 space-y-1.5">
        {rows.map(({ i, set, plan }) => {
          const done = !!set
          return (
            <div key={i} className={cx('grid grid-cols-[2rem_1fr_1fr_3.25rem] items-center gap-2 rounded-2xl p-1 transition-colors duration-300', done && 'bg-brand-soft')}>
              <span className={cx('text-center text-subhead font-semibold', done ? 'text-brand-ink' : 'text-ink-3')}>{i + 1}</span>
              <NumberInput value={set ? set.weightKg : plan.weight} ariaLabel={`Satz ${i + 1} Gewicht`} placeholder={bodyweight ? '0' : '–'} onChange={(n) => edit(i, { weight: n })} inputClassName="!min-h-12 text-headline" />
              <NumberInput
                value={set ? set.reps : plan.reps}
                integer
                ariaLabel={`Satz ${i + 1} ${seconds ? 'Sekunden' : 'Wiederholungen'}`}
                placeholder={String(range[1])}
                onChange={(n) => edit(i, { reps: n })}
                inputClassName="!min-h-12 text-headline"
              />
              <button
                type="button"
                aria-label={done ? `Satz ${i + 1} zurücknehmen` : `Satz ${i + 1} erledigt`}
                aria-pressed={done}
                onClick={() => void tick(i)}
                className={cx('press flex size-12 items-center justify-center rounded-2xl transition-colors duration-200', done ? 'btn-accent animate-pop' : 'bg-fill text-ink-3')}
              >
                <IconCheck size={26} />
              </button>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" aria-label="Satz hinzufügen" onClick={addSet} className="press flex h-11 flex-1 items-center justify-center rounded-full bg-fill text-ink">
          <IconPlus size={20} />
        </button>
        {rows.length > 1 && !rows.at(-1)?.set && (
          <button type="button" aria-label="Letzten Satz entfernen" onClick={removeSet} className="press flex size-11 shrink-0 items-center justify-center rounded-full bg-fill text-ink-2">
            <IconTrash size={20} />
          </button>
        )}
      </div>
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
  const swapping = picker?.mode === 'swap'
  const library = useLiveQuery(async () => (swapping ? db.exercises.toArray() : null), [swapping])
  const [finishing, setFinishing] = useState(false)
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

  const workSets = sets.filter((s) => s.kind === 'work').length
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

  const move = async (exId: string, dir: -1 | 1) => {
    const index = ids.indexOf(exId)
    const j = index + dir
    if (index < 0 || j < 0 || j >= ids.length) return
    const next = [...ids]
    ;[next[index], next[j]] = [next[j], next[index]]
    await setSessionExercises(session.id, next)
    setMenu(null)
  }

  const finish = async () => {
    setRest(null)
    if (workSets === 0) {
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
            key={ex.id}
            ex={ex}
            index={index}
            session={session}
            logged={sets.filter((s) => s.exerciseId === ex.id && s.kind === 'work')}
            prescription={planned.get(ex.id)}
            partner={partnerOf(ex.id)}
            onRest={(sec) => setRest({ endsAt: Date.now() + sec * 1000, total: sec })}
            onMenu={() => setMenu(ex.id)}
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
            {ids[0] !== menuEx.id && <ListRow title="Nach oben" onClick={() => void move(menuEx.id, -1)} />}
            {ids.at(-1) !== menuEx.id && <ListRow title="Nach unten" onClick={() => void move(menuEx.id, 1)} />}
            <ListRow title={menuHasSets ? 'Mit Sätzen entfernen' : 'Entfernen'} destructive onClick={() => void remove(menuEx.id)} />
          </Group>
        )}
      </Sheet>

      <Sheet
        open={finishing}
        onClose={() => setFinishing(false)}
        title={workSets ? 'Training beenden?' : 'Training verwerfen?'}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setFinishing(false)}>
              Weiter
            </Button>
            <Button variant={workSets ? 'primary' : 'danger'} size="lg" className="flex-1" onClick={() => void finish()}>
              {workSets ? 'Beenden' : 'Verwerfen'}
            </Button>
          </div>
        }
      >
        <p className="pb-2 text-subhead text-ink-2">
          {workSets
            ? `${count(workSets, 'Satz', 'Sätze')} in ${count(new Set(sets.map((s) => s.exerciseId)).size, 'Übung', 'Übungen')}. Nicht abgehakte Sätze werden nicht gespeichert.`
            : 'Kein Satz ist abgehakt, es gibt also nichts zu speichern.'}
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
