// Today: the workout that is due (or the rest day) and what is left to eat. Nothing
// else; everything else has its own tab. Arrows at the top step through days,
// ahead to what is planned and back to what was done.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToday } from '../hooks'
import { addDays, formatDayLong, relativeDay } from '../lib/dates'
import { IconChevronLeft, IconChevronRight } from '../ui/icons'
import { IconButton, Screen, TodayButton } from '../ui/kit'
import { NutritionCard } from './shared/NutritionCard'
import { TrainingCard } from './shared/TrainingCard'

export default function Today() {
  const navigate = useNavigate()
  const today = useToday()
  const [offset, setOffset] = useState(0)
  const day = addDays(today, offset)
  return (
    <Screen
      title={relativeDay(day, today)}
      subtitle={formatDayLong(day)}
      actions={
        <>
          {offset !== 0 && <TodayButton onClick={() => setOffset(0)} />}
          <IconButton label="Vorheriger Tag" variant="fill" onClick={() => setOffset(offset - 1)}>
            <IconChevronLeft size={20} />
          </IconButton>
          <IconButton label="Nächster Tag" variant="fill" onClick={() => setOffset(offset + 1)}>
            <IconChevronRight size={20} />
          </IconButton>
        </>
      }
    >
      <div className="space-y-4">
        <TrainingCard key={day} date={day} today={today} />
        <NutritionCard date={day} onClick={() => navigate(offset === 0 ? '/food' : `/food?d=${day}`)} />
      </div>
    </Screen>
  )
}
