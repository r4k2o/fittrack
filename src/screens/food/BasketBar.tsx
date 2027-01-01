// The card at the foot of the add page: everything picked so far, each to change or take
// out again, and one button that logs it all.

import { useState } from 'react'
import { count, fmt1, fmt2, fmtInt } from '../../lib/format'
import { servingLabel } from '../../lib/recipes'
import { asEntry, changeInBasket, itemKcal, itemName, logBasket, removeFromBasket, restoreToBasket, type BasketItem } from '../../store/basket'
import { deleteEntries, MEAL_LABEL } from '../../store/diary'
import { IconTrash } from '../../ui/icons'
import { Button, IconButton, StickyFooter } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { PortionSheet } from './PortionSheet'

function amount(i: BasketItem): string {
  if (i.kind === 'meal') return count(i.template.items.length, 'Zutat', 'Zutaten')
  if (i.kind === 'quick') return ''
  const { grams, servingName, servingCount } = i.portion
  return servingName && servingCount ? `${fmt2(servingCount)} × ${servingLabel(servingName)}` : `${fmt1(grams)} g`
}

/** Logs the whole basket, with one undo that brings it back. */
export function useLogBasket() {
  const toast = useToast()
  return async (rows: readonly BasketItem[]) => {
    const entries = await logBasket(rows)
    if (!entries.length) return
    haptic('success')
    toast({
      message: `${count(entries.length, 'Eintrag', 'Einträge')} · ${fmtInt(entries.reduce((n, e) => n + e.macros.kcal, 0))} kcal eingetragen`,
      action: {
        label: 'Rückgängig',
        onClick: () => void deleteEntries(entries.map((e) => e.id)).then(() => restoreToBasket(rows)),
      },
    })
  }
}

export function BasketBar({ items, onLogged }: { items: BasketItem[]; onLogged: () => void }) {
  const log = useLogBasket()
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<(BasketItem & { kind: 'food' }) | null>(null)
  const [entry, setEntry] = useState<ReturnType<typeof asEntry> | null>(null)
  const total = items.reduce((n, i) => n + itemKcal(i), 0)
  const mixed = new Set(items.map((i) => i.meal)).size > 1

  const edit = (i: BasketItem) => {
    if (i.kind !== 'food') return
    setEditing(i)
    setEntry(asEntry(i))
  }

  const logAll = async () => {
    setBusy(true)
    try {
      await log(items)
      onLogged()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {items.length > 0 && (
        <StickyFooter>
          <section aria-label="Noch nicht eingetragen" className="card animate-rise w-full overflow-hidden !shadow-float">
            <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5">
              <h2 className="text-headline">{mixed ? 'Ausgewählt' : MEAL_LABEL[items[0].meal]}</h2>
              <span className="text-subhead tabular-nums text-ink-2">
                {count(items.length, 'Lebensmittel', 'Lebensmittel')} · {fmtInt(total)} kcal
              </span>
            </div>
            {/* newest first, so what was just added is in sight */}
            <ul className="mt-1 max-h-[26dvh] divide-y divide-line overflow-y-auto px-4">
              {[...items].reverse().map((i) => (
                <li key={i.key} className="flex items-center gap-2">
                  <button type="button" onClick={() => edit(i)} className="min-h-12 min-w-0 flex-1 py-1.5 text-left">
                    <span className="block truncate text-base">{itemName(i)}</span>
                    <span className="block truncate text-subhead text-ink-2">{[amount(i), `${fmtInt(itemKcal(i))} kcal`, mixed && MEAL_LABEL[i.meal]].filter(Boolean).join(' · ')}</span>
                  </button>
                  <IconButton label={`${itemName(i)} entfernen`} className="-mr-2.5 text-ink-2" onClick={() => removeFromBasket([i.key])}>
                    <IconTrash size={18} />
                  </IconButton>
                </li>
              ))}
            </ul>
            <div className="p-3">
              <Button block size="lg" disabled={busy} onClick={() => void logAll()}>
                {items.length === 1 ? 'Eintragen' : 'Alle eintragen'}
              </Button>
            </div>
          </section>
        </StickyFooter>
      )}
      <PortionSheet
        open={!!editing}
        food={editing?.food ?? null}
        date={editing?.date ?? ''}
        meal={editing?.meal ?? 'snacks'}
        entry={entry}
        onClose={() => setEditing(null)}
        onChange={(portion, meal) => {
          if (editing) changeInBasket(editing.key, { kind: 'food', food: editing.food, portion, source: editing.source }, meal)
          setEditing(null)
        }}
        onRemove={() => {
          if (editing) removeFromBasket([editing.key])
          setEditing(null)
        }}
      />
    </>
  )
}
