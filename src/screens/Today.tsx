// Today: the workout that is due (or the rest day) and what is left to eat. Nothing
// else; everything else has its own tab.

import { useNavigate } from 'react-router-dom'
import { useToday } from '../hooks'
import { formatDayLong } from '../lib/dates'
import { Screen } from '../ui/kit'
import { NutritionCard } from './shared/NutritionCard'
import { TrainingCard } from './shared/TrainingCard'

export default function Today() {
  const navigate = useNavigate()
  const today = useToday()
  return (
    <Screen eyebrow={formatDayLong(today)} title="Heute">
      <div className="space-y-4 pt-1">
        <TrainingCard today={today} />
        <NutritionCard date={today} onClick={() => navigate('/food')} />
      </div>
    </Screen>
  )
}
