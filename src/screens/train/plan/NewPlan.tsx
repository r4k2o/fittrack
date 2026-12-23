// Put the plan together by hand (OwnPlan.tsx), or questionnaire, then preview: "Plan übernehmen" saves it as the active plan,
// the button with the arrows offers a different mix of exercises for the same answers.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { draftPlan } from '../../../store/ownplan'
import { adoptPlan } from '../../../store/plans'
import { IconEdit, IconRepeat } from '../../../ui/icons'
import { Button, Group, ListRow, Screen, Spinner, StickyFooter } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'
import { PlanPreview } from './PlanPreview'
import { PlanQuestions } from './PlanQuestions'
import { usePlanDraft } from './usePlanDraft'

export default function NewPlan() {
  const navigate = useNavigate()
  const toast = useToast()
  const draft = usePlanDraft()
  const own = useLiveQuery(async () => (await draftPlan()) ?? null, [])
  const [step, setStep] = useState<'questions' | 'preview'>('questions')
  const [saving, setSaving] = useState(false)

  const use = async () => {
    if (!draft.plan) return
    setSaving(true)
    await adoptPlan(draft.plan)
    haptic('success')
    toast({ message: 'Plan gespeichert' })
    navigate('/train', { replace: true })
  }

  return (
    <Screen
      back={step === 'preview' ? undefined : '/train'}
      title={step === 'questions' ? 'Neuer Plan' : 'Dein Plan'}
      large={false}
      actions={
        step === 'preview' ? (
          <Button size="sm" variant="glass" onClick={() => setStep('questions')}>
            Antworten ändern
          </Button>
        ) : undefined
      }
      bottomPad={false}
      className="pb-[calc(env(safe-area-inset-bottom)+7rem)]"
    >
      {!draft.answers ? (
        <div className="flex justify-center py-16 text-ink-2">
          <Spinner />
        </div>
      ) : step === 'questions' ? (
        <>
          <Group className="mb-6 mt-2">
            <ListRow
              className="min-h-[72px]"
              icon={<IconEdit size={18} />}
              iconTone="train"
              title={<b className="font-semibold">Selbst zusammenstellen</b>}
              subtitle={own ? 'Entwurf weiterbearbeiten' : 'Tage und Übungen frei wählen'}
              onClick={() => navigate('/train/plan/own')}
            />
          </Group>
          <h2 className="mb-4 px-1 text-title2">Oder erstellen lassen</h2>
          <PlanQuestions value={draft.answers} onChange={(a) => draft.setAnswers(a)} />
          <StickyFooter>
            <Button
              block
              size="lg"
              disabled={!draft.plan}
              onClick={() => {
                haptic()
                draft.resetVariant()
                setStep('preview')
                window.scrollTo({ top: 0 })
              }}
            >
              Plan erstellen
            </Button>
          </StickyFooter>
        </>
      ) : draft.plan ? (
        <>
          <PlanPreview plan={draft.plan} exercises={draft.exercises} fix={draft.fix} onFix={(f) => draft.setAnswers(f.answers)} />
          <StickyFooter>
            <Button
              size="lg"
              variant="secondary"
              aria-label="Mit anderen Übungen neu erstellen"
              onClick={() => {
                haptic()
                draft.regenerate()
              }}
            >
              <IconRepeat size={20} />
            </Button>
            <Button size="lg" className="flex-1" disabled={saving} onClick={() => void use()}>
              Plan übernehmen
            </Button>
          </StickyFooter>
        </>
      ) : null}
    </Screen>
  )
}
