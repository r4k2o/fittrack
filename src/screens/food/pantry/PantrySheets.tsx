// Two bottom sheets for the pantry: adjusting what is left of an item, and adding a
// food with an amount (from search or a scanned barcode).

import { useState } from 'react'
import type { Food } from '../../../db'
import type { PantryItem, Unit } from '../../../kitchen/db'
import { fmtInt } from '../../../lib/format'
import { fmtAmount, lowThreshold } from '../../../lib/pantry'
import { addToPantry, removeItem, restoreItem, updateItem } from '../../../store/pantry'
import { IconTrash } from '../../../ui/icons'
import { Button, Field, NumberInput, Segmented, Sheet, Stepper } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'

/** What is left of one item: quick fills, an exact amount, the package size and the warning mark. */
export function PantryItemSheet({ item, onClose }: { item: PantryItem | null; onClose: () => void }) {
  return item ? <ItemSheet key={item.id} item={item} onClose={onClose} /> : null
}

function ItemSheet({ item, onClose }: { item: PantryItem; onClose: () => void }) {
  const toast = useToast()
  const [remaining, setRemaining] = useState<number | null>(item.remaining)
  const [pkg, setPkg] = useState<number | null>(item.packageAmount)
  const [lowAt, setLowAt] = useState<number | null>(item.lowAt ?? null)

  const unit = item.unit
  const save = async () => {
    await updateItem({ ...item, remaining: remaining ?? 0, packageAmount: pkg && pkg > 0 ? pkg : null, lowAt: lowAt != null && lowAt >= 0 ? lowAt : null })
    haptic('success')
    onClose()
  }
  const remove = async () => {
    const row = await removeItem(item.id)
    onClose()
    haptic()
    if (row) toast({ message: `${row.name} aus dem Vorrat entfernt`, action: { label: 'Rückgängig', onClick: () => void restoreItem(row) } })
  }
  const quick: { label: string; value: number }[] = [{ label: 'Leer', value: 0 }]
  if (pkg) quick.push({ label: 'Halb', value: Math.round(pkg / 2) }, { label: 'Voll', value: pkg }, { label: '+1 Packung', value: (remaining ?? 0) + pkg })
  const defaultLow = lowThreshold({ lowAt: null, packageAmount: pkg, pieceG: item.pieceG })

  return (
    <Sheet
      open
      onClose={onClose}
      title={item.name}
      footer={
        <Button block size="lg" onClick={() => void save()}>
          Sichern
        </Button>
      }
    >
      <div className="space-y-5 pb-1">
        {item.brand && <p className="-mt-1 text-[15px] text-ink-2">{item.brand}</p>}
        <Field label="Noch da">
          <NumberInput value={remaining} onChange={setRemaining} unit={unit} ariaLabel="Noch da" />
        </Field>
        <div className="flex flex-wrap gap-2">
          {quick.map((q) => (
            <Button
              key={q.label}
              size="sm"
              variant="secondary"
              onClick={() => {
                haptic()
                setRemaining(q.value)
              }}
            >
              {q.label}
            </Button>
          ))}
        </div>
        <Field label="Packungsgröße" hint="Für „Voll“ und „+1 Packung“ und die Warnung.">
          <NumberInput value={pkg} onChange={setPkg} unit={unit} placeholder="z. B. 500" ariaLabel="Packungsgröße" />
        </Field>
        <Field label="Bald-leer-Warnung ab" hint={defaultLow ? `Ohne Angabe: ab ${fmtAmount(defaultLow, unit)}, einem Fünftel der Packung.` : 'Ohne Angabe: erst wenn es leer ist.'}>
          <NumberInput value={lowAt} onChange={setLowAt} unit={unit} placeholder={defaultLow ? fmtInt(defaultLow) : '0'} ariaLabel="Warnung ab" />
        </Field>
        <Button block variant="danger" onClick={() => void remove()}>
          <IconTrash size={18} /> Aus dem Vorrat entfernen
        </Button>
      </div>
    </Sheet>
  )
}

/**
 * Adds a food with an amount. With a known package size the amount is a number of
 * packages; without one it is grams or millilitres, and the size can be entered.
 */
export function AddToPantrySheet({ food, onClose, onAdded }: { food: Food | null; onClose: () => void; onAdded?: (name: string) => void }) {
  return food ? <AddSheet key={food.id} food={food} onClose={onClose} onAdded={onAdded} /> : null
}

function AddSheet({ food, onClose, onAdded }: { food: Food; onClose: () => void; onAdded?: (name: string) => void }) {
  const toast = useToast()
  const [packs, setPacks] = useState(1)
  const [pkg, setPkg] = useState<number | null>(food.packageAmount ?? null)
  const [unit, setUnit] = useState<Unit>(food.packageUnit ?? 'g')
  const [amount, setAmount] = useState<number | null>(null)

  const total = pkg ? packs * pkg : amount
  const add = async () => {
    if (!total || total <= 0) return
    const item = await addToPantry({ ...food, packageAmount: pkg ?? food.packageAmount, packageUnit: unit }, total, { packageAmount: pkg ?? null, unit })
    haptic('success')
    onClose()
    if (onAdded) onAdded(item.name)
    else toast({ message: `${item.name} im Vorrat` })
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="In den Vorrat"
      footer={
        <Button block size="lg" disabled={!total || total <= 0} onClick={() => void add()}>
          {total ? `${fmtAmount(total, unit)} hinzufügen` : 'Hinzufügen'}
        </Button>
      }
    >
      <div className="space-y-5 pb-1">
        <div>
          <p className="text-[19px] font-semibold">{food.name}</p>
          <p className="text-[15px] text-ink-2">{[food.brand, `${fmtInt(food.per100.kcal)} kcal pro 100 ${unit}`].filter(Boolean).join(' · ')}</p>
        </div>
        <Field label="Einheit" group>
          <Segmented
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'g', label: 'Gramm' },
              { value: 'ml', label: 'Milliliter' },
            ]}
          />
        </Field>
        <Field label="Packungsgröße" hint={pkg ? undefined : 'Leer lassen, wenn es keine Packung gibt (z. B. lose Ware).'}>
          <NumberInput value={pkg} onChange={setPkg} unit={unit} placeholder="z. B. 500" ariaLabel="Packungsgröße" />
        </Field>
        {pkg ? (
          <Field label="Packungen" group>
            <Stepper value={packs} onChange={(n) => setPacks(Math.max(1, n))} min={1} />
          </Field>
        ) : (
          <Field label="Menge">
            <NumberInput value={amount} onChange={setAmount} unit={unit} placeholder="z. B. 750" ariaLabel="Menge" />
          </Field>
        )}
      </div>
    </Sheet>
  )
}
