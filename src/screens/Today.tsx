// Today: the workout that is due (or the rest day) and what is left to eat. Nothing
// else; everything else has its own tab. The calendar at the top leads to any other day,
// with the workouts done and planned in colour.

import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToday } from '../hooks'
import { formatDayLong, relativeDay } from '../lib/dates'
import { trainingMarksBetween, type PlanDayFull } from '../store/plans'
import { CalendarDialog } from '../ui/Calendar'
import { IconCalendar } from '../ui/icons'
import { IconButton, Screen, TodayButton } from '../ui/kit'
import { NutritionCard } from './shared/NutritionCard'
import { TrainingCard } from './shared/TrainingCard'
import { DaySheet } from './train/DaySheet'

export default function Today() {
  const navigate = useNavigate()
  const today = useToday()
  /** Another day picked in the calendar; without one it is today, also after midnight. */
  const [picked, setPicked] = useState<string | null>(null)
  const day = picked ?? today
  const setDay = (d: string) => setPicked(d === today ? null : d)
  const [open, setOpen] = useState<PlanDayFull | null>(null)
  const [pickDay, setPickDay] = useState(false)
  const closePick = useCallback(() => setPickDay(false), [])
  // the days the calendar shows
  const [month, setMonth] = useState<[string, string] | null>(null)
  const showMonth = useCallback((from: string, to: string) => setMonth([from, to]), [])
  const marks = useLiveQuery(async () => (month ? trainingMarksBetween(month[0], month[1], today) : new Map()), [month, today])

  return (
    <Screen
      title={relativeDay(day, today)}
      subtitle={formatDayLong(day)}
      actions={
        <>
          {day !== today && <TodayButton onClick={() => setDay(today)} />}
          <IconButton label="Tag wählen" variant="fill" onClick={() => setPickDay(true)}>
            <IconCalendar size={20} />
          </IconButton>
        </>
      }
    >
      <div className="space-y-4">
        <TrainingCard key={day} date={day} today={today} onOpen={setOpen} />
        <NutritionCard date={day} onClick={() => navigate(day === today ? '/food' : `/food?d=${day}`)} />
      </div>
      <DaySheet day={open} date={day} today={today} onClose={() => setOpen(null)} />
      <CalendarDialog open={pickDay} onClose={closePick} value={day} today={today} onSelect={setDay} marks={marks} onMonth={showMonth} />
    </Screen>
  )
}
