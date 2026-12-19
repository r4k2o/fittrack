// Today: the workout that is due (or the rest day) and what is left to eat. Nothing
// else; everything else has its own tab. Arrows beside the title step through days;
// other days show what was eaten there, the workout card stays with today.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToday } from '../hooks'
import { addDays, formatDayLong, relativeDay } from '../lib/dates'
import { IconChevronLeft, IconChevronRight } from '../ui/icons'
import { IconButton, Screen } from '../ui/kit'
import { NutritionCard } from './shared/NutritionCard'
import { TrainingCard } from './shared/TrainingCard'

export default function Today() {
  const navigate = useNavigate()
  const today = useToday()
  const [offset, setOffset] = useState(0)
  const day = addDays(today, offset)
  return (
    <Screen>
      <div className="flex items-center justify-between gap-2 pb-3">
        <IconButton label="Vorheriger Tag" onClick={() => setOffset(offset - 1)}>
          <IconChevronLeft />
        </IconButton>
        <button type="button" className="min-w-0 flex-1 text-center" onClick={() => setOffset(0)} aria-label={offset ? 'Zurück zu heute' : undefined}>
          <span className="block text-[17px] font-semibold text-ink-2">{formatDayLong(day)}</span>
          <h1 className="text-title">{relativeDay(day, today)}</h1>
        </button>
        <IconButton label="Nächster Tag" onClick={() => setOffset(offset + 1)}>
          <IconChevronRight />
        </IconButton>
      </div>
      <div className="space-y-4 pt-1">
        {offset === 0 && <TrainingCard today={today} />}
        <NutritionCard date={day} onClick={() => navigate(offset === 0 ? '/food' : `/food?d=${day}`)} />
      </div>
    </Screen>
  )
}
