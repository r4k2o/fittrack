// The way into the kitchen from the food page, with what is there and what is left to buy.

import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { fmtInt } from '../../../lib/format'
import { portionNumber } from '../../../lib/menu'
import { kitchenCounts } from '../../../store/menu'
import { IconCart, IconPot } from '../../../ui/icons'
import { cx, IconTile } from '../../../ui/kit'

export function KitchenCard({ today, className }: { today: string; className?: string }) {
  const navigate = useNavigate()
  const n = useLiveQuery(() => kitchenCounts(today), [today])
  const text = n && [n.cooked > 0 ? `${portionNumber(n.cooked)} vorgekocht` : '', n.chosen > 0 ? `${fmtInt(n.chosen)} ausgesucht` : ''].filter(Boolean).join(' · ')
  return (
    <div className={cx('card flex items-center !p-0', className)}>
      <button type="button" onClick={() => navigate('/food/kitchen')} className="press-row flex min-h-[68px] min-w-0 flex-1 items-center gap-3 rounded-card py-2.5 pl-4 pr-2 text-left">
        <IconTile tone="food">
          <IconPot size={22} />
        </IconTile>
        <span className="min-w-0 flex-1">
          <span className="block text-headline">Küche</span>
          <span className="block truncate text-subhead text-ink-2">{n ? text || 'Gerichte aussuchen' : '\u00a0'}</span>
        </span>
      </button>
      <button type="button" aria-label={n?.toBuy ? `Einkaufsliste, ${fmtInt(n.toBuy)} offen` : 'Einkaufsliste'} onClick={() => navigate('/food/kitchen?tab=shop')} className="press relative mr-3 flex size-11 shrink-0 items-center justify-center rounded-full bg-fill">
        <IconCart size={20} />
        {!!n?.toBuy && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-caption font-semibold tabular-nums text-page">{fmtInt(n.toBuy)}</span>}
      </button>
    </div>
  )
}
