import { useNavigate } from 'react-router-dom'
import { startPlanDay, type PlanDayFull } from '../../store/plans'
import { activeSession, startSession } from '../../store/training'
import { haptic } from '../../ui/motion'

/** Starts a planned workout, or an empty one without a day; a workout already running opens instead. */
export function useStartWorkout() {
  const navigate = useNavigate()
  return async (day: PlanDayFull | null, home = false) => {
    haptic()
    const s = (await activeSession()) ?? (day ? await startPlanDay(day, { home }) : await startSession('Training'))
    navigate(`/train/session/${s.id}`)
  }
}
