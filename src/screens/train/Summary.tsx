import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, type Exercise, type SetKind, type SetLog } from '../../db'
import { formatDayLong } from '../../lib/dates'
import { fmt1, fmt2, fmtDuration, fmtInt } from '../../lib/format'
import { workingWeight, type NextTarget } from '../../lib/progression'
import { ASSISTED, findRecords, sessionStats } from '../../lib/training'
import { e1rm } from '../../lib/trends'
import { deleteSession, exerciseHistory, getSetup, nextTargetFor, previousBests, replaceSets, saveRoutineFromSession, saveSetup, sessionPrescriptions, type EditedSet } from '../../store/training'
import { IconCheck, IconEdit, IconTrophy } from '../../ui/icons'
import { Button, Card, cx, EmptyState, IconButton, IconTile, Screen, SectionTitle, Sheet, TextInput } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { ExerciseHistorySheet } from '../shared/ExerciseHistory'
import { ExerciseIcon } from '../shared/ExerciseIcon'
import { ProgressChip } from './ProgressChip'
import { SetEditor } from './SetEditor'

/** "75 kg × 8, 8, 7", or just the reps without a weight. */
function targetText(t: NextTarget, seconds: boolean): string {
  const reps = t.sets.map((s) => s.reps).join(', ')
  const unit = seconds ? ' s' : ''
  return t.sets[0].weightKg > 0 ? `${fmt2(t.sets[0].weightKg)} kg × ${reps}${unit}` : `${reps}${unit || ' Wdh.'}`
}

export default function Summary() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const session = useLiveQuery(async () => (await db.sessions.get(id)) ?? null, [id])
  const sets = useLiveQuery(() => db.setLogs.where('sessionId').equals(id).toArray(), [id])
  const exercises = useLiveQuery(async () => {
    const s = await db.sessions.get(id)
    const rows = s ? await db.exercises.bulkGet(s.exerciseIds) : []
    return rows.filter((e): e is Exercise => !!e)
  }, [id])
  const records = useLiveQuery(async () => {
    const s = await db.sessions.get(id)
    if (!s) return []
    const logged = await db.setLogs.where('sessionId').equals(id).toArray()
    return findRecords(logged, await previousBests(s.exerciseIds, id))
  }, [id])
  // What the next workout will ask for, as long as this one is the latest with the exercise.
  const targets = useLiveQuery(async () => {
    const s = await db.sessions.get(id)
    const out = new Map<string, NextTarget>()
    if (!s) return out
    const rows = (await db.exercises.bulkGet(s.exerciseIds)).filter((e): e is Exercise => !!e)
    const plan = s.planDayId ? await db.planExercises.where('planDayId').equals(s.planDayId).toArray() : []
    const prescribed = sessionPrescriptions(s, plan, new Map(rows.map((e) => [e.id, e])))
    for (const ex of rows) {
      if ((await exerciseHistory(ex.id)).at(-1)?.sessionId !== s.id) continue
      const t = await nextTargetFor(ex, prescribed.get(ex.id), { today: s.date })
      if (t) out.set(ex.id, t)
    }
    return out
  }, [id])
  const [naming, setNaming] = useState<string | null>(null)
  const [editing, setEditing] = useState<Exercise | null>(null)
  const [history, setHistory] = useState<Exercise | null>(null)
  const closeHistory = useCallback(() => setHistory(null), [])
  const closeEditor = useCallback(() => setEditing(null), [])

  if (session === undefined || !sets || !exercises) return null
  if (session === null) {
    return (
      <Screen back="/train" title="Training">
        <EmptyState title="Dieses Training gibt es nicht mehr" />
      </Screen>
    )
  }

  const stats = sessionStats(sets)
  const duration = session.endedAt ? (new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()) / 1000 : 0
  const name = (exId: string) => exercises.find((e) => e.id === exId)?.name ?? 'Übung'
  const byExercise = (exId: string, kind: SetKind = 'work') => sets.filter((s) => s.exerciseId === exId && s.kind === kind).sort((a, b) => a.setIndex - b.setIndex)

  const saveSets = async (ex: Exercise, next: EditedSet[]) => {
    const kinds = (list: readonly { kind: SetKind }[]) => list.map((s) => s.kind).sort().join()
    const changed = kinds(next) !== kinds(sets.filter((s) => s.exerciseId === ex.id))
    const undoSets = await replaceSets(session, ex.id, next)
    // Turned into a warm-up set or back: from now on, as in the workout itself. Older
    // workouts are only put right.
    let undoSetup = async () => undefined as void
    const work = next.filter((s) => s.kind === 'work')
    if (changed && next.some((s) => s.kind === 'warmup') && work.length && (await exerciseHistory(ex.id)).at(-1)?.sessionId === session.id) {
      const before = await getSetup(ex.id)
      const workKg = workingWeight(work)
      const warmups = next.filter((s) => s.kind === 'warmup').map((s) => ({ kg: s.weightKg, of: workKg || null, reps: s.reps }))
      await saveSetup(ex.id, { ...before, warmups })
      undoSetup = () => saveSetup(ex.id, before)
    }
    haptic('success')
    setEditing(null)
    toast({
      message: `${ex.name} korrigiert`,
      action: {
        label: 'Rückgängig',
        onClick: async () => {
          await undoSets()
          await undoSetup()
        },
      },
    })
  }

  const saveRoutine = async () => {
    if (!naming?.trim()) return
    await saveRoutineFromSession(session.id, naming.trim())
    haptic('success')
    setNaming(null)
    toast({ message: `Als Routine „${naming.trim()}“ gespeichert` })
  }

  const remove = async () => {
    const keep: SetLog[] = sets
    const row = session
    await deleteSession(session.id)
    navigate('/train', { replace: true })
    toast({
      message: 'Training gelöscht',
      action: {
        label: 'Rückgängig',
        onClick: async () => {
          await db.sessions.put(row)
          await db.setLogs.bulkPut(keep)
        },
      },
    })
  }

  return (
    <Screen back="/train" title={session.name} subtitle={formatDayLong(session.date)}>
      <Card className="animate-rise text-center">
        <span className="animate-pop mx-auto flex size-16 items-center justify-center rounded-full btn-accent">
          <IconCheck size={34} />
        </span>
        <p className="mt-4 text-title2">Training geschafft</p>
        <p className="mt-1 text-subhead text-ink-2">
          {session.name} · {formatDayLong(session.date)}
        </p>
        <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-2xl bg-fill py-3">
          {[
            { label: 'Dauer', value: fmtDuration(duration) },
            { label: 'Sätze', value: fmtInt(stats.workSets) },
            { label: 'Volumen, kg', value: fmtInt(stats.volumeKg) },
          ].map((x) => (
            <div key={x.label}>
              <div className="truncate text-title2">{x.value}</div>
              <div className="text-footnote font-semibold text-ink-2">{x.label}</div>
            </div>
          ))}
        </div>
      </Card>

      {records && records.length > 0 && (
        <>
          <SectionTitle>Rekorde</SectionTitle>
          <Card className="space-y-4">
            {records.map((r) => (
              <div key={r.exerciseId} className="flex items-center gap-3">
                <IconTile tone="train">
                  <IconTrophy size={22} />
                </IconTile>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{name(r.exerciseId)}</span>
                  <span className="block text-subhead text-ink-2">
                    Geschätztes 1RM {fmt1(r.e1rm)} kg{r.previous != null ? `, vorher ${fmt1(r.previous)} kg` : ' · erster Rekord'}
                  </span>
                </span>
              </div>
            ))}
          </Card>
        </>
      )}

      <SectionTitle>Übungen</SectionTitle>
      <div className="space-y-2.5">
        {exercises.map((ex) => {
          const list = byExercise(ex.id)
          const warmups = byExercise(ex.id, 'warmup')
          const target = targets?.get(ex.id)
          const seconds = ex.unit === 'seconds'
          const best = Math.max(0, ...list.map((s) => e1rm(s.weightKg, s.reps) ?? 0))
          return (
            <Card key={ex.id} className={cx(!list.length && 'opacity-80')}>
              <div className="flex items-center gap-1">
                <button type="button" aria-label={`${ex.name}: Verlauf ansehen`} onClick={() => setHistory(ex)} className="press flex min-w-0 flex-1 items-center gap-3 text-left">
                  <ExerciseIcon ex={ex} />
                  <span className="min-w-0">
                    <span className="line-clamp-2 font-semibold leading-snug">{ex.name}</span>
                    {best > 0 && <span className="block text-footnote font-semibold text-ink-2">e1RM {fmt1(best)} kg</span>}
                    {!list.length && <span className="block text-footnote font-semibold text-ink-2">Kein Satz abgehakt</span>}
                  </span>
                </button>
                <IconButton label={list.length ? `${ex.name}: Sätze korrigieren` : `${ex.name}: Sätze nachtragen`} className="-mr-2 text-ink-2" onClick={() => setEditing(ex)}>
                  <IconEdit size={20} />
                </IconButton>
              </div>
              {list.length + warmups.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {warmups.map((s) => (
                    <span key={s.id} className="rounded-full border border-line px-2.5 py-1 text-subhead tabular-nums text-ink-2">
                      <span className="sr-only">Aufwärmsatz </span>
                      <span aria-hidden>W </span>
                      {fmt2(s.weightKg)} × {s.reps}
                    </span>
                  ))}
                  {list.map((s) => (
                    <span key={s.id} className="rounded-full bg-fill px-2.5 py-1 text-subhead font-semibold tabular-nums">
                      {fmt2(s.weightKg)} × {s.reps}
                    </span>
                  ))}
                </div>
              )}
              {target && (
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
                  <p className="min-w-0 text-subhead text-ink-2">
                    Nächstes Mal <span className="font-semibold tabular-nums text-ink">{targetText(target, seconds)}</span>
                  </p>
                  <ProgressChip target={target} seconds={seconds} assisted={ASSISTED.has(ex.id)} className="shrink-0" />
                </div>
              )}
            </Card>
          )
        })}
      </div>

      <div className="mt-6 space-y-2">
        {!session.planDayId && stats.workSets > 0 && (
          <Button block size="lg" variant="secondary" onClick={() => setNaming(session.name === 'Training' || session.name === 'Workout' ? '' : session.name)}>
            Als Routine speichern
          </Button>
        )}
        <Button block size="lg" onClick={() => navigate('/train')}>
          Fertig
        </Button>
        <Button block variant="ghost" className="!text-danger" onClick={() => void remove()}>
          Training löschen
        </Button>
      </div>

      <Sheet
        open={naming != null}
        onClose={() => setNaming(null)}
        title="Als Routine speichern"
        footer={
          <Button block size="lg" disabled={!naming?.trim()} onClick={() => void saveRoutine()}>
            Speichern
          </Button>
        }
      >
        <p className="mb-3 text-subhead text-ink-2">Gleiche Übungen und Satzzahl. Beim nächsten Mal startet jeder Satz mit den Werten von heute.</p>
        <TextInput autoFocus placeholder="z. B. Oberkörper A" value={naming ?? ''} onChange={(e) => setNaming(e.target.value)} />
      </Sheet>
      {editing && <SetEditor key={editing.id} ex={editing} sets={sets.filter((s) => s.exerciseId === editing.id)} onClose={closeEditor} onSave={(next) => saveSets(editing, next)} />}
      <ExerciseHistorySheet ex={history} onClose={closeHistory} />
    </Screen>
  )
}
