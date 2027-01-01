// How the week went in a few lines: weight against the planned rate, food, muscles that
// came up short, steps and cardio, and at most one suggestion.

import type { ReactNode } from 'react'
import { fmt1, fmtInt, signedKg, signedPct } from '../../lib/format'
import type { WeeklyReview } from '../../lib/review'
import { MIN_READINGS } from '../../lib/trends'
import { GROUP_LABEL, VOLUME_MINIMUM } from '../../lib/volume'
import { applyKcalChange } from '../../store/progress'
import { IconAlert, IconCheckCircle, IconFood, IconFootprints, IconScale, IconSparkle, IconTimer, IconTrain } from '../../ui/icons'
import { Button, Card } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3.5 py-3">
      <span className="mt-0.5 flex w-6 shrink-0 justify-center text-ink-2">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-subhead text-ink-2">{label}</p>
        <div className="text-base">{children}</div>
      </div>
    </div>
  )
}

const STATUS: Record<NonNullable<WeeklyReview['status']>, string> = {
  on: 'Im Zielbereich',
  below: 'Unter dem Zielbereich',
  above: 'Über dem Zielbereich',
  fast: 'Schneller als empfohlen',
}

export function WeeklyReviewCard({ review }: { review: WeeklyReview }) {
  const toast = useToast()
  const r = review
  return (
    <Card className="animate-rise">
      <div className="divide-y divide-line">
        <Row icon={<IconScale size={20} />} label="Gewicht im Wochenschnitt">
          {r.weightChangeKg != null && r.rate != null ? (
            <>
              <span className="font-semibold tabular-nums">{signedKg(r.weightChangeKg)}</span>
              <span className="text-ink-2"> · {signedPct(r.rate)} zur Vorwoche</span>
              {r.status && (
                <span className={`mt-1 flex items-center gap-1 text-subhead font-semibold ${r.status === 'on' ? 'text-brand-ink' : 'text-warn-ink'}`}>
                  {r.status === 'on' ? <IconCheckCircle size={14} /> : <IconAlert size={14} />}
                  {STATUS[r.status]}
                </span>
              )}
              {r.wait && <span className="mt-1 block text-subhead text-ink-2">{r.wait}</span>}
            </>
          ) : (
            <span className="text-ink-2">Zu wenige Messungen: Für den Vergleich braucht es {MIN_READINGS} in dieser und {MIN_READINGS} in der Woche davor.</span>
          )}
        </Row>
        <Row icon={<IconFood size={20} />} label="Essen">
          {r.adherence ? (
            <span>
              <b className="tabular-nums">{r.adherence.onTarget}</b> von {r.adherence.logged} erfassten Tagen im Ziel
            </span>
          ) : (
            <span className="text-ink-2">Nichts erfasst</span>
          )}
        </Row>
        {r.trained && (
          <Row icon={<IconTrain size={20} />} label="Muskeln">
            {r.lowGroups.length ? (
              <span>
                Unter {VOLUME_MINIMUM} Sätzen: {r.lowGroups.map((g) => `${GROUP_LABEL[g.group]} ${fmt1(g.sets).replace(/,0$/, '')}`).join(', ')}
              </span>
            ) : (
              <span>Alle geplanten Muskeln trainiert</span>
            )}
          </Row>
        )}
        {r.avgSteps != null && (
          <Row icon={<IconFootprints size={20} />} label="Schritte">
            {fmtInt(r.avgSteps)} am Tag
          </Row>
        )}
        {r.cardioMin > 0 && (
          <Row icon={<IconTimer size={20} />} label="Cardio">
            {fmtInt(r.cardioMin)} von 150 moderaten Minuten (WHO)
          </Row>
        )}
      </div>
      {r.suggestion && (
        <div className="mt-2 rounded-2xl bg-fill p-3">
          <p className="flex items-start gap-2 text-subhead">
            <IconSparkle size={18} className="mt-0.5 shrink-0 text-ink-2" />
            {r.suggestion.text}
          </p>
          {r.suggestion.kcalDelta != null && (
            <Button
              size="sm"
              className="mt-2"
              onClick={async () => {
                await applyKcalChange(r.suggestion!.kcalDelta!)
                haptic('success')
                toast({ message: `Kalorienziel ab heute um ${Math.abs(r.suggestion!.kcalDelta!)} kcal ${r.suggestion!.kcalDelta! > 0 ? 'erhöht' : 'gesenkt'}` })
              }}
            >
              {r.suggestion.kcalDelta > 0 ? '+' : '−'}
              {Math.abs(r.suggestion.kcalDelta)} kcal übernehmen
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
