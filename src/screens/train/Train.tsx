// Training: the week as a calendar, the workout of the chosen day, the plan behind one
// button, and what was trained lately.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db, type PlanDay, type PlanExercise } from '../../db'
import { useToday } from '../../hooks'
import { weekMinutes, WHO_WEEKLY_MIN } from '../../lib/cardio'
import { addDays, formatDayLong, formatDayShort, relativeDay, weekStart } from '../../lib/dates'
import { fmtInt, fmtMinutes } from '../../lib/format'
import { cardioBetween } from '../../store/cardio'
import { activePlan, trainingMarks, type CalendarMark, type PlanDayFull } from '../../store/plans'
import { activeSession, deleteRoutine, listRoutines, recentSessions, startSession } from '../../store/training'
import { IconChevronRight, IconDots, IconPlay, IconPlus, IconTimer, IconTrain } from '../../ui/icons'
import { Group, IconButton, IconTile, ListRow, Screen, SectionTitle, Sheet, TodayButton } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { TrainingCard } from '../shared/TrainingCard'
import { useStartWorkout } from '../shared/useStartWorkout'
import { WeekStrip } from '../shared/WeekStrip'
import { DaySheet } from './DaySheet'

const NO_MARKS = new Map<string, CalendarMark>()

type Routine = { day: PlanDay; exercises: PlanExercise[] }

export default function Train() {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const startWorkout = useStartWorkout()
  const [params, setParams] = useSearchParams()
  const date = params.get('d') ?? today
  const setDate = (d: string) => setParams(d === today ? {} : { d }, { replace: true })
  const monday = weekStart(date)
  const thisMonday = weekStart(today)
  const marks = useLiveQuery(() => trainingMarks(monday, today), [monday, today])
  const active = useLiveQuery(async () => !!(await activeSession()))
  const plan = useLiveQuery(async () => (await activePlan(date < today ? today : date))?.plan ?? null, [date, today])
  const routines = useLiveQuery(() => listRoutines())
  const history = useLiveQuery(() => recentSessions(5))
  const cardio = useLiveQuery(async () => weekMinutes(await cardioBetween(thisMonday, addDays(thisMonday, 6))), [thisMonday])
  const [open, setOpen] = useState<PlanDayFull | null>(null)
  const [routineMenu, setRoutineMenu] = useState<Routine | null>(null)

  const startRoutine = async (r: Routine) => {
    haptic()
    const s = (await activeSession()) ?? (await startSession(r.day.name, r.exercises.map((e) => e.exerciseId), r.day.id))
    navigate(`/train/session/${s.id}`)
  }

  const removeRoutine = async (r: Routine) => {
    await deleteRoutine(r.day.id)
    setRoutineMenu(null)
    toast({
      message: `Routine „${r.day.name}“ gelöscht`,
      action: {
        label: 'Rückgängig',
        onClick: async () => {
          await db.planDays.put(r.day)
          await db.planExercises.bulkPut(r.exercises)
        },
      },
    })
  }

  return (
    <Screen eyebrow={date === today ? formatDayLong(date) : relativeDay(date, today)} title="Training" actions={date !== today && <TodayButton onClick={() => setDate(today)} />}>
      <WeekStrip selected={date} today={today} onSelect={setDate} onWeek={(m) => setDate(m === thisMonday ? today : m)} training={marks ?? NO_MARKS} />

      <div className="mt-4">
        <TrainingCard date={date} today={today} onOpen={setOpen} />
      </div>

      <button type="button" onClick={() => navigate('/train/plan')} className="card press mt-4 flex w-full items-center gap-3.5 !p-4 text-left">
        <IconTile tone="train" size={44}>
          <IconTrain size={23} />
        </IconTile>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold">Trainingsplan</span>
          {plan && <span className="block truncate text-[15px] text-ink-2">{plan.name}</span>}
        </span>
        <IconChevronRight size={18} className="shrink-0 text-ink-3" />
      </button>

      <Group className="mt-4">
        {!active && <ListRow icon={<IconPlus size={18} strokeWidth={2.6} />} iconTone="slate" title="Freies Training" onClick={() => void startWorkout(null)} />}
        <ListRow icon={<IconTimer size={18} />} iconTone="protein" title="Cardio" detail={`${fmtInt(cardio?.moderateEquivalent ?? 0)} / ${WHO_WEEKLY_MIN} Min`} onClick={() => navigate('/train/cardio')} />
      </Group>

      {routines && routines.length > 0 && (
        <>
          <SectionTitle>Routinen</SectionTitle>
          <div className="card divide-y divide-line overflow-hidden">
            {routines.map((r) => (
              <div key={r.day.id} className="flex items-center gap-1 py-2.5 pl-4 pr-2">
                <p className="min-w-0 flex-1 truncate text-[17px] font-semibold">{r.day.name}</p>
                <IconButton label={`${r.day.name} starten`} variant="fill" className="size-10" onClick={() => void startRoutine(r)}>
                  <IconPlay size={15} />
                </IconButton>
                <IconButton label={`${r.day.name}: Optionen`} className="size-10 text-ink-2" onClick={() => setRoutineMenu(r)}>
                  <IconDots size={20} />
                </IconButton>
              </div>
            ))}
          </div>
        </>
      )}

      {history && history.length > 0 && (
        <>
          <SectionTitle>Verlauf</SectionTitle>
          <Group>
            {history.map((s) => (
              <ListRow
                key={s.id}
                title={s.name}
                subtitle={formatDayShort(s.date)}
                detail={fmtMinutes((new Date(s.endedAt ?? s.startedAt).getTime() - new Date(s.startedAt).getTime()) / 1000)}
                onClick={() => navigate(`/train/summary/${s.id}`)}
              />
            ))}
          </Group>
        </>
      )}

      <DaySheet day={open} date={date} today={today} onClose={() => setOpen(null)} />

      <Sheet open={!!routineMenu} onClose={() => setRoutineMenu(null)} title={routineMenu?.day.name}>
        {routineMenu && (
          <Group className="!shadow-none">
            <ListRow title="Routine löschen" destructive onClick={() => void removeRoutine(routineMenu)} />
          </Group>
        )}
      </Sheet>
    </Screen>
  )
}
