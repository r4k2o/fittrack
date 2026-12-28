// Corrects the sets of a finished workout: weight, reps and kind, a set too many or one
// that was never ticked. Nothing is written before "Speichern".

import { useCallback, useState } from 'react'
import type { Exercise, SetKind, SetLog } from '../../db'
import type { EditedSet } from '../../store/training'
import { IconPlus, IconTrash } from '../../ui/icons'
import { Button, IconButton, NumberInput, Sheet } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { SetKindButton, SetKindMenu, setName } from './SetKind'

interface Draft {
  key: string
  id?: string
  kind: SetKind
  weight: number | null
  reps: number | null
}

const order = (rows: readonly Draft[]) => [...rows.filter((r) => r.kind === 'warmup'), ...rows.filter((r) => r.kind === 'work')]

export function SetEditor({ ex, sets, onClose, onSave }: { ex: Exercise; sets: readonly SetLog[]; onClose: () => void; onSave: (sets: EditedSet[]) => Promise<void> }) {
  const bodyweight = ex.equipment === 'bodyweight' || ex.equipment === 'band'
  const seconds = ex.unit === 'seconds'
  const [rows, setRows] = useState<Draft[]>(() => {
    const logged = [...sets].sort((a, b) => a.setIndex - b.setIndex).map((s): Draft => ({ key: s.id, id: s.id, kind: s.kind, weight: s.weightKg, reps: s.reps }))
    return logged.length ? order(logged) : [{ key: 'new', kind: 'work', weight: bodyweight ? 0 : null, reps: null }]
  })
  const [choosing, setChoosing] = useState<{ key: string; at: DOMRect } | null>(null)
  const closeChoice = useCallback(() => setChoosing(null), [])
  const [busy, setBusy] = useState(false)

  const numbered = rows.map((r, i) => ({ ...r, index: rows.slice(0, i).filter((x) => x.kind === r.kind).length }))
  const chosen = numbered.find((r) => r.key === choosing?.key)
  const change = (key: string, patch: Partial<Draft>) => setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const remove = (key: string) => {
    haptic()
    setRows((cur) => cur.filter((r) => r.key !== key))
  }
  const add = () => {
    haptic()
    setRows((cur) => {
      const last = cur.findLast((r) => r.kind === 'work')
      return [...cur, { key: crypto.randomUUID(), kind: 'work', weight: last?.weight ?? (bodyweight ? 0 : null), reps: last?.reps ?? null }]
    })
  }
  const complete = rows.every((r) => (r.weight != null || bodyweight) && r.reps != null && r.reps > 0)

  const save = async () => {
    setBusy(true)
    try {
      await onSave(rows.map((r) => ({ ...(r.id ? { id: r.id } : {}), kind: r.kind, weightKg: r.weight ?? 0, reps: r.reps ?? 0 })))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Sheet
        open
        onClose={onClose}
        title={ex.name}
        footer={
          <Button block size="lg" disabled={!complete || busy || (!sets.length && !rows.length)} onClick={() => void save()}>
            Speichern
          </Button>
        }
      >
        <div className="grid grid-cols-[2.75rem_1fr_1fr_2.75rem] items-center gap-2 px-1 text-footnote font-semibold text-ink-2">
          <span className="text-center">Satz</span>
          <span className="pl-1">{bodyweight ? '+ kg' : 'kg'}</span>
          <span className="pl-1">{seconds ? 'Sek.' : 'Wdh.'}</span>
          <span />
        </div>
        <div className="mt-1.5 space-y-2">
          {numbered.map((r) => (
            <div key={r.key} className="grid grid-cols-[2.75rem_1fr_1fr_2.75rem] items-center gap-2 px-1">
              <SetKindButton kind={r.kind} index={r.index} onChoose={(at) => setChoosing({ key: r.key, at })} />
              <NumberInput value={r.weight} ariaLabel={`${setName(r.kind, r.index)} Gewicht`} placeholder={bodyweight ? '0' : '–'} onChange={(weight) => change(r.key, { weight })} inputClassName="!min-h-12 text-headline" />
              <NumberInput value={r.reps} integer ariaLabel={`${setName(r.kind, r.index)} ${seconds ? 'Sekunden' : 'Wiederholungen'}`} placeholder="–" onChange={(reps) => change(r.key, { reps })} inputClassName="!min-h-12 text-headline" />
              <IconButton label={`${setName(r.kind, r.index)} löschen`} className="text-ink-2" onClick={() => remove(r.key)}>
                <IconTrash size={20} />
              </IconButton>
            </div>
          ))}
        </div>
        <Button block variant="secondary" className="mt-3" onClick={add}>
          <IconPlus size={18} /> Satz
        </Button>
        <p className="mt-3 px-1 text-subhead text-ink-2">Rekorde, Statistik und die Vorgabe fürs nächste Mal werden danach neu berechnet.</p>
      </Sheet>
      <SetKindMenu
        choice={chosen && choosing ? { kind: chosen.kind, index: chosen.index, at: choosing.at } : null}
        onClose={closeChoice}
        onPick={(kind) => chosen && setRows((cur) => order(cur.map((r) => (r.key === chosen.key ? { ...r, kind } : r))))}
      />
    </>
  )
}
