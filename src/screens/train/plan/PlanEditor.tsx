// Everything about the plan in one place: see it, change it, make a new one, look up
// exercises. The plan is ordinary data: rename and reorder days, set their weekdays, swap an
// exercise for another of the same movement, change sets, reps, reserve and rest,
// pair supersets, add or remove sessions. The volume bars and the warnings follow
// every edit. With `draft` the same editor builds a plan by hand (OwnPlan.tsx).

import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, type Exercise, type PlanExercise } from '../../../db'
import { alternativesFor, GENERATOR_VERSION, groupsToRest, weeklyTargets } from '../../../lib/planner'
import { ownDayNames } from '../../../lib/ownplan'
import { dayMinutes } from '../../../lib/shortweek'
import { GROUP_LABEL, primaryGroups, spacingIssues, volumeOf, WEEKDAY_LONG, WEEKDAY_SHORT } from '../../../lib/volume'
import {
  addPlanDay,
  addPlanExercise,
  deletePlan,
  movePlanDay,
  orderPlanExercises,
  planAnswers,
  regularPlan,
  removePlanDay,
  removePlanExercise,
  renamePlan,
  restorePlan,
  restorePlanDay,
  restorePlanExercises,
  toggleSuperset,
  updatePlanDay,
  updatePlanExercise,
} from '../../../store/plans'
import { adoptDraft, discardDraft, draftPlan, isOwnPlan } from '../../../store/ownplan'
import { count } from '../../../lib/format'
import { IconDots, IconPlus, IconRepeat, IconSearch, IconTrain } from '../../../ui/icons'
import { Button, Card, Chip, EmptyState, Field, Group, IconButton, ListRow, Notice, Screen, Segmented, Sheet, Spinner, Stepper, StickyFooter, TextInput } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'
import { ExercisePicker } from '../ExercisePicker'
import { ExerciseLine, SupersetFrame, WeekRhythm } from './PlanPreview'
import { fmtRest, groupPairs } from './planFormat'
import { VolumeBars } from './VolumeBars'
import { PlanAssistant } from './PlanAssistant'
import { useSetting } from '../../../hooks'
import { ExerciseIcon } from '../../shared/ExerciseIcon'
import { ReorderSheet } from '../../shared/ReorderSheet'

export default function PlanEditor({ draft = false }: { draft?: boolean }) {
  const navigate = useNavigate()
  const toast = useToast()
  const bundle = useLiveQuery(async () => (await (draft ? draftPlan() : regularPlan())) ?? null, [draft])
  const all = useLiveQuery(() => db.exercises.toArray(), [])
  const exercises = useMemo(() => new Map((all ?? []).map((e) => [e.id, e])), [all])
  const [daySheet, setDaySheet] = useState<string | null>(null)
  const [exSheet, setExSheet] = useState<string | null>(null)
  /** The day whose exercises are being put in order. */
  const [sorting, setSorting] = useState<string | null>(null)
  const [picker, setPicker] = useState<{ mode: 'add'; dayId: string } | { mode: 'swap'; rowId: string } | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [assistant, setAssistant] = useState(false)
  const aiKey = useSetting('aiApiKey')

  if (bundle === undefined || !all)
    return (
      <Screen back="/train" title="Trainingsplan">
        <div className="flex justify-center py-16 text-ink-2">
          <Spinner />
        </div>
      </Screen>
    )
  if (bundle === null)
    return (
      <Screen back="/train" title="Trainingsplan">
        <EmptyState icon={<IconTrain size={28} />} title="Noch kein Plan">
          Beantworte ein paar Fragen oder stell ihn selbst zusammen.
          <Button className="mt-4" onClick={() => navigate('/train/plan/new')}>
            Plan erstellen
          </Button>
        </EmptyState>
        <Group>
          <ListRow icon={<IconSearch size={20} />} title="Übungen" onClick={() => navigate('/train/exercises')} />
        </Group>
      </Screen>
    )

  const { plan } = bundle
  // A draft shows the names its days will get from their exercises.
  const names = draft ? ownDayNames(bundle.days.map((d) => ({ name: d.name, groups: d.exercises.map((x) => (exercises.has(x.exerciseId) ? primaryGroups(exercises.get(x.exerciseId)!)[0] : undefined)) }))) : []
  const days = draft ? bundle.days.map((d, i) => ({ ...d, name: names[i] })) : bundle.days
  const answers = planAnswers(plan)
  const rows = days.flatMap((d) => d.exercises)
  const volume = volumeOf(rows.map((x) => ({ exercise: exercises.get(x.exerciseId), sets: x.sets })))
  const targets = answers ? weeklyTargets(answers) : undefined
  const spacing = spacingIssues(days.map((d) => ({ weekday: d.weekday, groups: new Set(d.exercises.flatMap((x) => groupsToRest(exercises.get(x.exerciseId) ?? { id: '', primary: [] }))) })))
  const minutes = new Map(days.map((d) => [d.id, dayMinutes(d, exercises)]))
  const over = answers ? days.filter((d) => (minutes.get(d.id) ?? 0) > answers.minutes) : []
  const longest = Math.max(0, ...minutes.values())
  const sheetDay = days.find((d) => d.id === daySheet)
  const sheetRow = rows.find((x) => x.id === exSheet)
  const sheetEx = sheetRow ? exercises.get(sheetRow.exerciseId) : undefined
  const swapRow = picker?.mode === 'swap' ? rows.find((x) => x.id === picker.rowId) : undefined
  const swapEx = swapRow ? exercises.get(swapRow.exerciseId) : undefined

  const removeDay = async (dayId: string) => {
    const saved = await removePlanDay(dayId)
    setDaySheet(null)
    if (!saved) return
    toast({ message: `${saved.day.name} entfernt`, action: { label: 'Rückgängig', onClick: () => restorePlanDay(saved) } })
  }
  const removeRow = async (id: string) => {
    const saved = await removePlanExercise(id)
    setExSheet(null)
    toast({ message: 'Übung entfernt', action: { label: 'Rückgängig', onClick: () => restorePlanExercises(saved) } })
  }
  const removePlan = async () => {
    const snap = await deletePlan(plan.id)
    navigate('/train', { replace: true })
    if (snap) toast({ message: 'Plan gelöscht', action: { label: 'Rückgängig', onClick: () => restorePlan(snap) } })
  }
  const pick = async (e: Exercise) => {
    if (!picker) return
    haptic()
    if (picker.mode === 'add') {
      // The list stays open for the next one; a second tap takes the exercise out again.
      const there = days.find((d) => d.id === picker.dayId)?.exercises.find((x) => x.exerciseId === e.id)
      if (there) await removePlanExercise(there.id)
      else await addPlanExercise(picker.dayId, e)
      return
    }
    await updatePlanExercise(picker.rowId, { exerciseId: e.id })
    setPicker(null)
  }
  const pickDay = picker?.mode === 'add' ? days.find((d) => d.id === picker.dayId) : undefined
  const empty = days.filter((d) => !d.exercises.length).length
  const adopt = async () => {
    if (!(await adoptDraft())) return
    haptic('success')
    toast({ message: 'Dein Plan gilt ab heute' })
    navigate('/train', { replace: true })
  }

  return (
    <Screen
      back={draft ? '/train/plan/new' : '/train'}
      title={draft ? 'Eigener Plan' : 'Trainingsplan'}
      actions={
        aiKey && !draft ? (
          <Button size="sm" variant="secondary" onClick={() => setAssistant(true)}>
            KI fragen
          </Button>
        ) : undefined
      }
    >
      <Card>
        <button type="button" className="press -m-1 block rounded-xl p-1 text-left" aria-label="Plan umbenennen" onClick={() => setRenaming(plan.name)}>
          <p className="text-title2">{plan.name}</p>
        </button>
        <p className="mt-0.5 text-subhead text-ink-2">
          {count(days.length, 'Einheit', 'Einheiten')} pro Woche{rows.length > 0 && ` · bis ${longest} Min`}{answers ? ` von ${answers.minutes}` : ''}
        </p>
        <div className="mt-4">
          <WeekRhythm weekdays={days.map((d) => d.weekday)} />
        </div>
      </Card>

      {!draft && (
        <Group className="mt-3">
          <ListRow
            icon={<IconRepeat size={20} />}
            title="Neuen Plan erstellen"
            subtitle={!isOwnPlan(plan) && (plan.generatorVersion ?? 0) < GENERATOR_VERSION ? 'Neu: 2 Sätze pro Übung, längere Pausen' : undefined}
            onClick={() => navigate('/train/plan/new')}
          />
          <ListRow icon={<IconSearch size={20} />} title="Übungen" onClick={() => navigate('/train/exercises')} />
        </Group>
      )}

      {(spacing.length > 0 || over.length > 0) && (
        <div className="mt-3 space-y-2">
          {spacing.map((s) => (
            <Notice key={`${s.group}${s.days.join()}`} tone="warn">
              {GROUP_LABEL[s.group]} wird am {WEEKDAY_LONG[days[s.days[0]].weekday ?? 0]} und {WEEKDAY_LONG[days[s.days[1]].weekday ?? 0]} trainiert, weniger als 48 Stunden
              Abstand. Passt es dir so, lass es; sonst verschieb eine Einheit.
            </Notice>
          ))}
          {over.map((d) => (
            <Notice key={d.id} tone="warn">
              {d.name} dauert etwa {minutes.get(d.id)} Minuten, mehr als die geplanten {answers?.minutes}.
            </Notice>
          ))}
        </div>
      )}

      {days.map((d, i) => {
        const groups = groupPairs(d.exercises.map((x) => ({ ...x, pairWith: x.supersetWith ?? null })))
        const line = (x: PlanExercise) => (
          <button key={x.id} type="button" className="press block w-full text-left" onClick={() => setExSheet(x.id)}>
            <ExerciseLine ex={exercises.get(x.exerciseId)} x={x} trailing={<IconDots size={18} className="text-ink-3" />} />
          </button>
        )
        return (
          <Card key={d.id} className="animate-rise mt-3" style={{ '--i': i } as CSSProperties}>
            <div className="flex items-center gap-2">
              <button type="button" className="press min-w-0 flex-1 rounded-xl text-left" onClick={() => setDaySheet(d.id)}>
                <p className="text-subhead font-semibold text-ink-2">
                  {d.weekday != null ? WEEKDAY_LONG[d.weekday] : 'Flexibel'}
                  {d.exercises.length > 0 && ` · ca. ${minutes.get(d.id)} Min`}
                </p>
                <h3 className="truncate text-title3">{d.name}</h3>
              </button>
              <IconButton label={`${d.name}: Optionen`} className="text-ink-2" onClick={() => setDaySheet(d.id)}>
                <IconDots size={20} />
              </IconButton>
            </div>
            <div className="mt-1 divide-y divide-line">
              {groups.map((g) =>
                g.length === 2 ? (
                  <SupersetFrame key={g[0].id}>{g.map((x) => line(x))}</SupersetFrame>
                ) : (
                  line(g[0])
                ),
              )}
            </div>
            {d.exercises.length ? (
              <Button size="sm" variant="secondary" className="mt-2" onClick={() => setPicker({ mode: 'add', dayId: d.id })}>
                <IconPlus size={16} /> Übung hinzufügen
              </Button>
            ) : (
              <Button block variant="secondary" className="mt-3" onClick={() => setPicker({ mode: 'add', dayId: d.id })}>
                <IconPlus size={18} /> Übungen auswählen
              </Button>
            )}
          </Card>
        )
      })}

      {days.length === 0 && (
        <Notice tone="warn" className="mt-3">
          Dieser Plan hat noch keine Einheiten. Füge unten eine hinzu.
        </Notice>
      )}
      <Button
        block
        variant="secondary"
        size="lg"
        className="mt-3"
        onClick={async () => {
          const used = new Set(days.map((d) => d.weekday))
          const free = [0, 1, 2, 3, 4, 5, 6].find((w) => !used.has(w)) ?? null
          await addPlanDay(plan.id, `Tag ${days.length + 1}`, free)
          haptic()
        }}
      >
        <IconPlus size={20} /> Einheit hinzufügen
      </Button>

      {rows.length > 0 && (
        <>
          <Card className="mt-6">
            <VolumeBars volume={volume} targets={targets} />
          </Card>
          <p className="mt-2 px-1 text-footnote leading-relaxed text-ink-2">Hilfsmuskeln zählen halb.</p>
        </>
      )}
      {draft ? (
        <Button block variant="ghost" className="mt-4 !text-danger" onClick={() => void discardDraft().then(() => navigate('/train/plan/new', { replace: true }))}>
          Entwurf verwerfen
        </Button>
      ) : (
        <Button block variant="danger" className="mt-4" onClick={() => void removePlan()}>
          Plan löschen
        </Button>
      )}
      {draft && (
        <StickyFooter>
          <Button block size="lg" disabled={!days.length || empty > 0} onClick={() => void adopt()}>
            {empty > 0 ? `Noch ${count(empty, 'Tag', 'Tage')} ohne Übungen` : 'Plan übernehmen'}
          </Button>
        </StickyFooter>
      )}

      {/* Day options */}
      <Sheet open={!!sheetDay} onClose={() => setDaySheet(null)} title={sheetDay?.name}>
        {sheetDay && (
          <div className="space-y-4 pb-1">
            <Field label="Name">
              <TextInput
                key={sheetDay.id}
                defaultValue={sheetDay.name}
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v && v !== sheetDay.name) void updatePlanDay(sheetDay.id, { name: v })
                }}
              />
            </Field>
            <Field label="Wochentag" group>
              <div className="flex flex-wrap gap-2">
                <Chip active={sheetDay.weekday == null} onClick={() => void updatePlanDay(sheetDay.id, { weekday: null })}>
                  Flexibel
                </Chip>
                {WEEKDAY_SHORT.map((w, idx) => (
                  <Chip key={w} active={sheetDay.weekday === idx} onClick={() => void updatePlanDay(sheetDay.id, { weekday: idx })}>
                    {w}
                  </Chip>
                ))}
              </div>
            </Field>
            <Group>
              {days.indexOf(sheetDay) > 0 && <ListRow title="Nach vorne" onClick={() => void movePlanDay(plan.id, sheetDay.id, -1)} />}
              {days.indexOf(sheetDay) < days.length - 1 && <ListRow title="Nach hinten" onClick={() => void movePlanDay(plan.id, sheetDay.id, 1)} />}
              <ListRow title="Einheit entfernen" destructive onClick={() => void removeDay(sheetDay.id)} />
            </Group>
          </div>
        )}
      </Sheet>

      {/* Exercise prescription */}
      <Sheet open={!!sheetRow} onClose={() => setExSheet(null)} title={sheetEx?.name}>
        {sheetRow && (
          <div className="space-y-4 pb-1">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Sätze" group>
                <Stepper value={sheetRow.sets} min={1} onChange={(n) => void updatePlanExercise(sheetRow.id, { sets: Math.min(8, Math.max(1, n)) })} />
              </Field>
              <Field label="Pause" group>
                <Stepper value={sheetRow.restSec} step={15} min={30} format={fmtRest} onChange={(n) => void updatePlanExercise(sheetRow.id, { restSec: Math.min(600, n) })} />
              </Field>
              <Field label={sheetEx?.unit === 'seconds' ? 'Sekunden, von' : 'Wdh., von'} group>
                <Stepper
                  value={sheetRow.repMin}
                  min={1}
                  step={sheetEx?.unit === 'seconds' ? 5 : 1}
                  onChange={(n) => void updatePlanExercise(sheetRow.id, { repMin: n, repMax: Math.max(n, sheetRow.repMax) })}
                />
              </Field>
              <Field label="bis" group>
                <Stepper
                  value={sheetRow.repMax}
                  min={1}
                  step={sheetEx?.unit === 'seconds' ? 5 : 1}
                  onChange={(n) => void updatePlanExercise(sheetRow.id, { repMax: n, repMin: Math.min(n, sheetRow.repMin) })}
                />
              </Field>
            </div>
            <Field label="Wdh. in Reserve" hint="Wie viele du am Satzende noch schaffen würdest" group>
              <Segmented
                value={sheetRow.targetRir}
                options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
                onChange={(n) => void updatePlanExercise(sheetRow.id, { targetRir: n })}
              />
            </Field>
            <Group>
              <ListRow
                title="Übung tauschen"
                subtitle="Gleiche Bewegung zuerst"
                onClick={() => {
                  setPicker({ mode: 'swap', rowId: sheetRow.id })
                  setExSheet(null)
                }}
              />
              <ListRow
                title={sheetRow.supersetWith ? 'Superset auflösen' : 'Superset mit der nächsten Übung'}
                onClick={async () => {
                  const r = await toggleSuperset(sheetRow.id)
                  if (r === 'none') toast({ message: 'Danach kommt keine Übung zum Kombinieren' })
                  haptic()
                }}
              />
              {(days.find((d) => d.id === sheetRow.planDayId)?.exercises.length ?? 0) > 1 && (
                <ListRow
                  title="Neu anordnen"
                  onClick={() => {
                    setSorting(sheetRow.planDayId)
                    setExSheet(null)
                  }}
                />
              )}
              <ListRow title="Aus der Einheit entfernen" destructive onClick={() => void removeRow(sheetRow.id)} />
            </Group>
          </div>
        )}
      </Sheet>

      <Sheet open={!!picker} onClose={() => setPicker(null)} title={picker?.mode === 'swap' ? `${swapEx?.name ?? ''} tauschen` : pickDay?.name}
        footer={
          pickDay && (
            <Button block size="lg" onClick={() => setPicker(null)}>
              {pickDay.exercises.length ? `Fertig · ${count(pickDay.exercises.length, 'Übung', 'Übungen')}` : 'Fertig'}
            </Button>
          )
        }
      >
        <ExercisePicker
          onPick={(e) => void pick(e)}
          exclude={swapEx ? [swapEx.id] : []}
          selected={pickDay?.exercises.map((x) => x.exerciseId)}
          suggest={swapEx ? alternativesFor(swapEx, all, answers ?? undefined) : undefined}
        />
      </Sheet>

      <ReorderSheet
        open={!!sorting}
        items={(days.find((d) => d.id === sorting)?.exercises ?? []).map((x) => {
          const ex = exercises.get(x.exerciseId)
          return { id: x.id, name: ex?.name ?? 'Übung', picture: <ExerciseIcon ex={ex} size={44} /> }
        })}
        onOrder={(ids) => sorting && void orderPlanExercises(sorting, ids)}
        onClose={() => setSorting(null)}
      />

      <PlanAssistant open={assistant} onClose={() => setAssistant(false)} bundle={bundle} answers={answers} exercises={exercises} library={all.filter((e) => !e.custom)} />

      <Sheet
        open={renaming != null}
        onClose={() => setRenaming(null)}
        title="Planname"
        footer={
          <Button
            block
            size="lg"
            disabled={!renaming?.trim()}
            onClick={async () => {
              if (renaming?.trim()) await renamePlan(plan.id, renaming.trim())
              setRenaming(null)
            }}
          >
            Speichern
          </Button>
        }
      >
        <TextInput autoFocus value={renaming ?? ''} onChange={(e) => setRenaming(e.target.value)} />
      </Sheet>
    </Screen>
  )
}
