// The goal weight on the weight card: how far it still is and roughly when it is reached at
// this pace. A tap sets or changes it.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Goal } from '../../db'
import { ageOn } from '../../lib/dates'
import { fmt1, fmt2 } from '../../lib/format'
import { goalForecast, goalWeightError, roughly, type GoalForecast } from '../../lib/goalweight'
import type { DayValue } from '../../lib/trends'
import { getProfile, setGoalWeight } from '../../store/profile'
import { IconTarget } from '../../ui/icons'
import { Button, Field, NumberInput, Sheet } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'

function when(f: GoalForecast, today: string): string {
  if (f.status === 'reached') return 'Erreicht. Unter Profil und Ziel kannst du auf Halten wechseln.'
  if (f.status === 'dated' && f.date) return `${f.planned ? 'Beim geplanten Tempo' : 'Beim jetzigen Tempo'} ${roughly(f.date, today)}`
  if (f.status === 'far') return 'Beim jetzigen Tempo dauert es länger als ein Jahr'
  return 'Beim jetzigen Tempo nicht absehbar'
}

export function GoalWeight({ goal, trend, current, today }: { goal: Goal; trend: readonly DayValue[]; /** The weight the card shows. */ current: number; today: string }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const profile = useLiveQuery(async () => (await getProfile()) ?? null)
  const [kg, setKg] = useState<number | null>(null)
  const targetKg = goal.targetWeightKg ?? null
  useEffect(() => {
    if (open) setKg(targetKg)
  }, [open, targetKg])
  if (goal.type === 'maintain' || profile === undefined) return null
  const ageYears = profile ? ageOn(profile.birthDate, today) : null
  // no goal weight for losing under 18, so nothing to offer either
  if (goal.type === 'cut' && ageYears != null && ageYears < 18) return null

  const forecast = targetKg != null ? goalForecast({ goal: goal.type, since: goal.startDate, startKg: goal.startWeightKg, targetKg, trend, nowKg: current, plannedPct: goal.ratePctPerWeek, today }) : null
  const error = kg != null && kg !== targetKg ? goalWeightError(goal.type, kg, current, { heightCm: profile?.heightCm, ageYears }) : null

  const save = async (next: number | null) => {
    if (next != null && error) return
    const before = targetKg
    await setGoalWeight(next)
    haptic('success')
    setOpen(false)
    toast({
      message: next == null ? 'Zielgewicht entfernt' : `Zielgewicht: ${fmt2(next)} kg`,
      action: { label: 'Rückgängig', onClick: () => void setGoalWeight(before) },
    })
  }

  return (
    <>
      {forecast && targetKg != null ? (
        <button type="button" onClick={() => setOpen(true)} className="glass-on-color press mt-3 block w-full rounded-2xl px-4 py-3 text-left">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-headline tabular-nums">Ziel {fmt2(targetKg)} kg</span>
            {forecast.status !== 'reached' && <span className="text-subhead tabular-nums text-white/85">noch {fmt1(forecast.leftKg)} kg</span>}
          </span>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/25">
            <span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(3, forecast.done * 100)}%` }} />
          </span>
          <span className="mt-2 block text-subhead text-white/85">{when(forecast, today)}</span>
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="glass-on-color press mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-subhead font-semibold">
          <IconTarget size={18} /> Zielgewicht festlegen
        </button>
      )}
      {createPortal(
        <Sheet
          open={open}
          onClose={() => setOpen(false)}
          title="Zielgewicht"
          footer={
            <div className="flex gap-2">
              {targetKg != null && (
                <Button variant="secondary" size="lg" onClick={() => void save(null)}>
                  Entfernen
                </Button>
              )}
              <Button size="lg" className="flex-1" disabled={kg == null || !!error} onClick={() => void save(kg)}>
                Speichern
              </Button>
            </div>
          }
        >
          <Field label="Wo willst du hin?" error={error} hint={`Du liegst gerade bei ${fmt1(current)} kg. Der Termin ist eine Schätzung aus deinem Tempo der letzten vier Wochen.`}>
            <NumberInput value={kg} unit="kg" autoFocus ariaLabel="Zielgewicht" onChange={setKg} onEnter={() => kg != null && !error && void save(kg)} />
          </Field>
        </Sheet>,
        document.body,
      )}
    </>
  )
}
