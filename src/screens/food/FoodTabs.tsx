// Switches the Food tab between the diary and the pantry.

import { useNavigate } from 'react-router-dom'
import { useRestockCount } from '../../hooks'
import { Segmented } from '../../ui/kit'
import { haptic } from '../../ui/motion'

export function FoodTabs({ current, className }: { current: 'diary' | 'pantry'; className?: string }) {
  const navigate = useNavigate()
  const restock = useRestockCount()
  return (
    <Segmented
      className={className}
      value={current}
      onChange={(v) => {
        haptic()
        navigate(v === 'pantry' ? '/food/pantry' : '/food', { replace: true })
      }}
      options={[
        { value: 'diary', label: 'Tagebuch' },
        {
          value: 'pantry',
          label: (
            <>
              Vorrat
              {restock > 0 && (
                <span aria-label={`${restock} bald leer`} className="min-w-5 rounded-full bg-warn px-1.5 text-[12px] font-bold leading-5 text-black/80 tabular-nums">
                  {restock}
                </span>
              )}
            </>
          ),
        },
      ]}
    />
  )
}
