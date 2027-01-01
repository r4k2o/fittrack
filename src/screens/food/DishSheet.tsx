// A dish that is one line in the diary, opened: how much of it was eaten, and its
// ingredients with their grams. Everything is for the whole dish; the share at the top says
// how much of it counts.

import { useEffect, useState } from 'react'
import type { DiaryEntry, DishPart, Food, Meal } from '../../db'
import { dishTotals, partOf, SHARES, shareText } from '../../lib/dish'
import { fmt1, fmtInt } from '../../lib/format'
import { roundNutrients, scaleNutrients } from '../../lib/macros'
import { deleteEntries, restoreEntries, updateDish } from '../../store/diary'
import { IconPlus, IconTrash } from '../../ui/icons'
import { Button, Field, Segmented, Sheet, TextInput } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { FoodSearchSheet } from './FoodSearchSheet'
import { MealChoice } from './MealChoice'
import { PartChip, PartRow } from './PartRow'

/** An ingredient while it is edited: the values it came with stay, so typing 0 in between loses nothing. */
interface Line {
  key: number
  from: DishPart
  grams: number
}

const partNow = ({ from, grams }: Line): DishPart => (grams === from.grams ? from : { ...from, grams, macros: roundNutrients(scaleNutrients(from.macros, (grams / from.grams) * 100)) })

export function DishSheet({ entry, onClose }: { entry: DiaryEntry | null; onClose: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [share, setShare] = useState(1)
  const [meal, setMeal] = useState<Meal>('lunch')
  const [lines, setLines] = useState<Line[]>([])
  const [swap, setSwap] = useState<number | 'new' | null>(null)

  useEffect(() => {
    if (!entry?.parts) return
    setName(entry.name)
    setShare(entry.share ?? 1)
    setMeal(entry.meal)
    setLines(entry.parts.map((from, key) => ({ key, from, grams: from.grams })))
  }, [entry])

  if (!entry) return null
  const parts = lines.filter((l) => l.grams > 0).map(partNow)
  const { grams, macros } = dishTotals(parts, share)

  const save = async () => {
    if (!parts.length) return
    await updateDish(entry, { name, parts, share, meal })
    haptic()
    onClose()
  }

  const remove = async () => {
    const rows = await deleteEntries([entry.id])
    toast({ message: `${entry.name} gelöscht`, action: { label: 'Rückgängig', onClick: () => restoreEntries(rows) } })
    onClose()
  }

  const pick = (f: Food) => {
    setLines((cur) => {
      if (swap === 'new') {
        const g = f.lastPortionG ?? f.servings[0]?.grams ?? 100
        return [...cur, { key: Date.now(), from: partOf(f, g), grams: g }]
      }
      return cur.map((l) => (l.key === swap ? { ...l, from: partOf(f, l.grams || 100), grams: l.grams || 100 } : l))
    })
    setSwap(null)
  }

  return (
    <>
      <Sheet
        open
        onClose={onClose}
        title={<span className="line-clamp-2 leading-tight">{entry.name}</span>}
        footer={
          <div className="flex gap-2">
            <Button variant="danger" size="lg" onClick={() => void remove()}>
              Löschen
            </Button>
            <Button className="flex-1" size="lg" disabled={!parts.length} onClick={() => void save()}>
              Speichern
            </Button>
          </div>
        }
      >
        <div className="space-y-4 pt-1">
          <div>
            <p className="text-title leading-none tabular-nums">
              {fmtInt(macros.kcal)} <span className="text-subhead font-semibold text-ink-2">kcal · {fmtInt(grams)} g</span>
            </p>
            <p className="mt-1.5 text-subhead tabular-nums text-ink-2">
              Eiweiß {fmt1(macros.protein)} · Kohlenh. {fmt1(macros.carbs)} · Fett {fmt1(macros.fat)} g
            </p>
          </div>
          <Field label="Davon gegessen" group>
            <Segmented value={share} options={SHARES.map((s) => ({ value: s as number, label: shareText(s) }))} onChange={setShare} />
          </Field>
          <Field label="Zutaten im ganzen Gericht" group>
            <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {lines.map((l) => (
                <PartRow key={l.key} name={l.from.name} note={l.from.brand} grams={l.grams} kcal={partNow(l).macros.kcal} onGrams={(g) => setLines(lines.map((x) => (x.key === l.key ? { ...x, grams: g } : x)))}>
                  <PartChip onClick={() => setSwap(l.key)}>Anderes …</PartChip>
                  {lines.length > 1 && (
                    <PartChip label={`${l.from.name} entfernen`} onClick={() => setLines(lines.filter((x) => x.key !== l.key))}>
                      <IconTrash size={16} />
                    </PartChip>
                  )}
                </PartRow>
              ))}
              <button type="button" className="press flex min-h-12 w-full items-center gap-2 px-4 text-subhead font-semibold" onClick={() => setSwap('new')}>
                <IconPlus size={18} /> Zutat hinzufügen
              </button>
            </div>
          </Field>
          <Field label="Name">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <MealChoice value={meal} onChange={setMeal} />
        </div>
      </Sheet>
      <FoodSearchSheet open={swap != null} title={swap === 'new' ? 'Zutat hinzufügen' : 'Lebensmittel wählen'} onClose={() => setSwap(null)} onPick={pick} />
    </>
  )
}
