// A plan by hand: choose the days, then fill them with exercises in the plan editor. The
// plan in use stays until "Plan übernehmen".

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { count } from '../../../lib/format'
import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../../../lib/volume'
import { createDraft, draftPlan } from '../../../store/ownplan'
import { Button, cx, Screen, StickyFooter } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import PlanEditor from './PlanEditor'

export default function OwnPlan() {
  const draft = useLiveQuery(async () => !!(await draftPlan()), [])
  const [days, setDays] = useState<number[]>([])
  if (draft === undefined) return null
  if (draft) return <PlanEditor draft />
  return (
    <Screen back="/train/plan/new" title="Eigener Plan">
      <section className="grad-card grad-violet animate-rise p-5">
        <h1 className="text-title2">An welchen Tagen trainierst du?</h1>
        <div className="mt-5 grid grid-cols-7 gap-1.5" role="group" aria-label="Trainingstage">
          {WEEKDAY_SHORT.map((w, d) => {
            const on = days.includes(d)
            return (
              <button
                key={w}
                type="button"
                aria-pressed={on}
                aria-label={WEEKDAY_LONG[d]}
                onClick={() => {
                  haptic()
                  setDays(on ? days.filter((x) => x !== d) : [...days, d])
                }}
                className={cx('press flex aspect-square items-center justify-center rounded-full text-subhead font-semibold', on ? 'btn-on-color' : 'glass-on-color')}
              >
                {w}
              </button>
            )
          })}
        </div>
      </section>
      <p className="mt-4 px-2 text-center text-subhead text-ink-2">Danach wählst du für jeden Tag die Übungen. Dein bisheriger Plan bleibt, bis du den neuen übernimmst.</p>
      <StickyFooter>
        <Button
          block
          size="lg"
          disabled={!days.length}
          onClick={() => {
            haptic()
            void createDraft(days)
          }}
        >
          {days.length ? `Weiter mit ${count(days.length, 'Tag', 'Tagen')}` : 'Weiter'}
        </Button>
      </StickyFooter>
    </Screen>
  )
}
