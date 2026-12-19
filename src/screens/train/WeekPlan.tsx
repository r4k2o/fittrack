// Plan the training week on its own, without the review: from the Train tab, any day.

import { useNavigate } from 'react-router-dom'
import { useToday } from '../../hooks'
import { Screen } from '../../ui/kit'
import { WeekPlanner } from '../shared/WeekPlanner'

export default function WeekPlan() {
  const navigate = useNavigate()
  const today = useToday()
  return (
    <Screen back="/train" title="Woche planen" large={false} bottomPad={false} className="pb-12">
      <WeekPlanner today={today} onAdopted={() => navigate('/train', { replace: true })} />
    </Screen>
  )
}
