// Progress on one page: the weekly summary, then the four numbers that matter: trend
// weight, how regularly you train, how much stronger you get, and calories against the
// target. Progress photos open from the top right.

import { useNavigate } from 'react-router-dom'
import { IconImage } from '../../ui/icons'
import { Button, Screen } from '../../ui/kit'
import { ConsistencyCard } from './Consistency'
import { KcalCard } from './KcalCard'
import { StrengthCard } from './StrengthCard'
import { WeeklySummary } from './WeeklySummary'
import { WeightCard } from './WeightCard'

export default function Progress() {
  const navigate = useNavigate()
  return (
    <Screen
      title="Fortschritt"
      actions={
        <Button size="sm" variant="secondary" onClick={() => navigate('/progress/photos')}>
          <IconImage size={18} /> Fotos
        </Button>
      }
    >
      <div className="space-y-4">
        <WeeklySummary />
        <WeightCard />
        <ConsistencyCard />
        <StrengthCard />
        <KcalCard />
      </div>
    </Screen>
  )
}
