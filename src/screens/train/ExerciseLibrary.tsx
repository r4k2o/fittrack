import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, type Equipment, type Exercise, type Muscle, type Pattern } from '../../db'
import { fmt2 } from '../../lib/format'
import { DEFAULT_LOAD_STEP, EQUIPMENT_LABEL, exerciseSubtitle, loadStep, MUSCLE_LABEL, PATTERN_LABEL } from '../../lib/training'
import { createCustomExercise, exerciseHistory } from '../../store/training'
import { IconPlus } from '../../ui/icons'
import { Button, Field, NumberInput, Screen, Segmented, Select, Sheet, TextInput, Toggle } from '../../ui/kit'
import { useToast } from '../../ui/toast'
import { ExerciseHistory } from '../shared/ExerciseHistory'
import { ExerciseIcon } from '../shared/ExerciseIcon'
import { ExerciseMotion, Figure } from '../shared/ExerciseMotion'
import { ExercisePicker } from './ExercisePicker'

const JOINT_LABEL: Record<string, string> = { shoulder: 'Schulter', elbow: 'Ellenbogen', wrist: 'Handgelenk', lowerBack: 'unterer Rücken', hip: 'Hüfte', knee: 'Knie' }

function Detail({ ex, onClose }: { ex: Exercise; onClose: () => void }) {
  const toast = useToast()
  const navigate = useNavigate()
  const [step, setStep] = useState<number | null>(loadStep(ex))
  const [view, setView] = useState<'how' | 'history'>('how')
  const trained = useLiveQuery(async () => (await exerciseHistory(ex.id, undefined, 1)).length > 0, [ex.id])
  const saveStep = async () => {
    if (step == null || step < 0) return
    await db.exercises.update(ex.id, { loadStepKg: step === DEFAULT_LOAD_STEP[ex.equipment] ? undefined : step, updatedAt: new Date().toISOString() })
    toast({ message: 'Steigerung gespeichert' })
  }
  const tabs = trained && (
    <Segmented
      value={view}
      options={[
        { value: 'how' as const, label: 'Übung' },
        { value: 'history' as const, label: 'Verlauf' },
      ]}
      onChange={setView}
    />
  )
  if (view === 'history')
    return (
      <div className="space-y-4">
        {tabs}
        <ExerciseHistory ex={ex} onOpenSession={(id) => navigate(`/train/summary/${id}`)} />
      </div>
    )
  return (
    <div className="space-y-4 pb-2">
      {tabs}
      {ex.custom ? (
        <div className="flex items-center gap-4">
          <ExerciseIcon ex={ex} size={112} />
          <p className="min-w-0 text-subhead text-ink-2">{exerciseSubtitle(ex)}</p>
        </div>
      ) : (
        <div className="grad-card grad-violet p-4">
          <ExerciseMotion ex={ex} />
        </div>
      )}
      {ex.jointStress.length > 0 && <p className="text-subhead text-ink-2">Belastet: {ex.jointStress.map((j) => JOINT_LABEL[j]).join(', ')}. Bei Schmerzen aufhören.</p>}
      <div className="flex items-end gap-2">
        <Field label="Kleinste Steigerung" hint="Um so viel steigt das Gewicht, sobald du bereit dafür bist.">
          <NumberInput value={step} unit="kg" ariaLabel="Steigerung" onChange={setStep} />
        </Field>
        <Button variant="secondary" className="mb-6" onClick={() => void saveStep()} disabled={step === loadStep(ex)}>
          Speichern
        </Button>
      </div>
      {ex.custom === 1 && (
        <Button
          variant="danger"
          block
          onClick={async () => {
            await db.exercises.delete(ex.id)
            onClose()
            toast({ message: `${ex.name} gelöscht`, action: { label: 'Rückgängig', onClick: () => void db.exercises.put(ex) } })
          }}
        >
          Übung löschen
        </Button>
      )}
    </div>
  )
}

function NewExercise({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [equipment, setEquipment] = useState<Equipment>('dumbbell')
  const [pattern, setPattern] = useState<Pattern>('isolation')
  const [primary, setPrimary] = useState<Muscle>('chest')
  const [compound, setCompound] = useState(false)
  const [unit, setUnit] = useState<'reps' | 'seconds'>('reps')
  const save = async () => {
    if (!name.trim()) return
    await createCustomExercise({ name: name.trim(), equipment, pattern, primary: [primary], secondary: [], jointStress: [], compound, unit, instructions: [] })
    onDone()
  }
  return (
    <div className="space-y-4 pb-2">
      <Field label="Name">
        <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Y-Raises am Kabel" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Gerät">
          <Select value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>
            {Object.entries(EQUIPMENT_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Hauptmuskel">
          <Select value={primary} onChange={(e) => setPrimary(e.target.value as Muscle)}>
            {Object.entries(MUSCLE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Bewegung">
        <Select
          value={pattern}
          onChange={(e) => {
            const p = e.target.value as Pattern
            setPattern(p)
            setCompound(p !== 'isolation')
          }}
        >
          {Object.entries(PATTERN_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      <div className="-mx-4 rounded-2xl">
        <Toggle label="Grundübung" hint="Mehrere Gelenke bewegen sich: längere Pause, weniger Wdh." checked={compound} onChange={setCompound} />
      </div>
      <Segmented
        value={unit}
        options={[
          { value: 'reps', label: 'Wiederholungen' },
          { value: 'seconds', label: 'Sekunden halten' },
        ]}
        onChange={setUnit}
      />
      <Button block size="lg" disabled={!name.trim()} onClick={() => void save()}>
        Übung speichern
      </Button>
    </div>
  )
}

/** Says what a tap on an exercise shows, by showing it. */
function InMotion({ paused, onOpen }: { paused: boolean; onOpen: (ex: Exercise) => void }) {
  const ex = useLiveQuery(() => db.exercises.get('fedb:Barbell_Squat'), [])
  if (!ex) return null
  return (
    <button type="button" onClick={() => onOpen(ex)} className="grad-card grad-violet press mb-4 flex w-full items-center gap-2 py-3 pl-5 pr-3 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-title3">Jede Übung in Bewegung</span>
        <span className="mt-1 block text-subhead text-white/90">Tipp auf eine Übung, dann siehst du die richtige Ausführung.</span>
      </span>
      <span className="block w-32 shrink-0">
        <Figure ex={ex} decorative paused={paused} className="h-36" />
      </span>
    </button>
  )
}

export default function ExerciseLibrary() {
  const [open, setOpen] = useState<Exercise | null>(null)
  const [creating, setCreating] = useState(false)
  return (
    <Screen
      back
      title="Übungen"
      actions={
        <Button size="sm" variant="secondary" onClick={() => setCreating(true)}>
          <IconPlus size={18} /> Neu
        </Button>
      }
    >
      <InMotion paused={!!open || creating} onOpen={setOpen} />
      <ExercisePicker onPick={setOpen} />
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name}>
        {open && <Detail ex={open} onClose={() => setOpen(null)} />}
      </Sheet>
      <Sheet open={creating} onClose={() => setCreating(false)} title="Neue Übung">
        <NewExercise onDone={() => setCreating(false)} />
      </Sheet>
      <p className="mt-4 text-center text-footnote text-ink-2">Standard-Steigerung: {Object.entries(DEFAULT_LOAD_STEP).filter(([, v]) => v > 0).map(([k, v]) => `${EQUIPMENT_LABEL[k as Equipment].toLowerCase()} ${fmt2(v)} kg`).join(', ')}.</p>
    </Screen>
  )
}
