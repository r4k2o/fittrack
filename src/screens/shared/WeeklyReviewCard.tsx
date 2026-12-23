// How the week went in a few lines: weight against the planned rate, food, muscles that
// came up short, steps and cardio, and at most one suggestion.

import type { ReactNode } from 'react'
import { fmt1, fmt2, fmtInt } from '../../lib/format'
import type { WeeklyReview } from '../../lib/review'
import { GROUP_LABEL, VOLUME_MINIMUM } from '../../lib/volume'
import { applyKcalChange } from '../../store/progress'
import { IconAlert, IconCheckCircle, IconFood, IconFootprints, IconScale, IconSparkle, IconTimer, IconTrain } from '../../ui/icons'
import { Button, Card, IconTile, type IconTone } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'

function Row({ icon, tone, label, children }: { icon: ReactNode; tone: IconTone; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3.5 py-3">
      <IconTile tone={tone} size={30}>
        {icon}
      </IconTile>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] text-ink-2">{label}</p>
        <div className="text-[17px]">{children}</div>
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
    <Card className="animate-rise !p-4">
      <div className="divide-y divide-line">
        <Row icon={<IconScale size={17} />} tone="body" label="Gewichtstrend">
          {r.weightChangeKg != null ? (
            <>
              <span className="font-semibold tabular-nums">
                {r.weightChangeKg >= 0 ? '+' : ''}
                {fmt1(r.weightChangeKg)} kg
              </span>
              {r.rate != null && <span className="text-ink-2"> · {`${r.rate > 0 ? '+' : ''}${fmt2(Math.round(r.rate * 100) / 100)} % pro Woche`}</span>}
              {r.status && (
                <span className={`mt-1 flex items-center gap-1 text-[15px] font-semibold ${r.status === 'on' ? 'text-brand-ink' : 'text-warn-ink'}`}>
                  {r.status === 'on' ? <IconCheckCircle size={14} /> : <IconAlert size={14} />}
                  {STATUS[r.status]}
                </span>
              )}
            </>
          ) : (
            <span className="text-ink-2">Zu wenige Messungen</span>
          )}
        </Row>
        <Row icon={<IconFood size={17} />} tone="food" label="Essen">
          {r.adherence ? (
            <span>
              <b className="tabular-nums">{r.adherence.onTarget}</b> von {r.adherence.logged} erfassten Tagen im Ziel
            </span>
          ) : (
            <span className="text-ink-2">Nichts erfasst</span>
          )}
        </Row>
        {r.trained && (
          <Row icon={<IconTrain size={17} />} tone="train" label="Muskeln">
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
          <Row icon={<IconFootprints size={17} />} tone="indigo" label="Schritte">
            {fmtInt(r.avgSteps)} am Tag
          </Row>
        )}
        {r.cardioMin > 0 && (
          <Row icon={<IconTimer size={17} />} tone="train" label="Cardio">
            {fmtInt(r.cardioMin)} von 150 moderaten Minuten (WHO)
          </Row>
        )}
      </div>
      {r.suggestion && (
        <div className="mt-2 rounded-[18px] bg-fill p-3">
          <p className="flex items-start gap-2 text-[15px]">
            <IconSparkle size={17} className="mt-0.5 shrink-0 text-brand-ink" />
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
