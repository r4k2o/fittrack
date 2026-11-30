// The shopping list: what runs low in the pantry comes on by itself; anything else is
// typed in. Ticked items stay below until the list is cleared. "Teilen" sends the open
// items as text, e.g. to whoever does the shopping.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { ShoppingItem } from '../../../kitchen/db'
import { count } from '../../../lib/format'
import { fmtAmount, remainingText } from '../../../lib/pantry'
import { addShopping, pantryItems, removeShopping, restoreShopping, shoppingList, toggleShopping } from '../../../store/pantry'
import { IconCart, IconCheck, IconPlus, IconShareUp, IconTrash } from '../../../ui/icons'
import { Button, cx, EmptyState, IconButton, Screen, SectionTitle, SwipeRow } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useActiveHousehold } from '../../../hooks'
import { useToast } from '../../../ui/toast'

function HouseholdLine() {
  const { households, current } = useActiveHousehold()
  return households.length > 1 ? <p className="mb-2 px-1 text-[15px] text-ink-2">Einkaufsliste für {current.name}</p> : null
}

export default function Shopping() {
  const toast = useToast()
  const list = useLiveQuery(() => shoppingList(), [])
  const pantry = useLiveQuery(async () => new Map((await pantryItems()).map((p) => [p.foodId, p])), [])
  const [text, setText] = useState('')
  const openItems = (list ?? []).filter((s) => !s.checked)
  const done = (list ?? []).filter((s) => s.checked)

  const add = async () => {
    const row = await addShopping(text)
    if (row) {
      haptic()
      setText('')
    }
  }
  const remove = async (ids: string[], label: string) => {
    const rows = await removeShopping(ids)
    haptic()
    toast({ message: label, action: { label: 'Rückgängig', onClick: () => void restoreShopping(rows) } })
  }
  const share = async () => {
    const body = openItems.map((s) => `• ${s.name}`).join('\n')
    try {
      if (navigator.share) await navigator.share({ title: 'Einkaufsliste', text: `Einkaufsliste\n${body}` })
      else {
        await navigator.clipboard.writeText(body)
        toast({ message: 'Liste kopiert' })
      }
    } catch {
      // closed the share sheet
    }
  }

  const Row = ({ s }: { s: ShoppingItem }) => {
    const p = s.foodId ? pantry?.get(s.foodId) : undefined
    return (
      <SwipeRow actions={[{ label: 'Löschen', icon: <IconTrash size={18} />, tone: 'danger', onClick: () => void remove([s.id], `${s.name} gelöscht`) }]}>
        <div className="flex min-h-[56px] items-center gap-3 px-4 py-2">
          <button
            type="button"
            role="checkbox"
            aria-checked={s.checked}
            aria-label={`${s.name} ${s.checked ? 'wieder offen' : 'gekauft'}`}
            onClick={() => {
              haptic()
              void toggleShopping(s.id)
            }}
            className={cx('press flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors', s.checked ? 'border-brand bg-brand text-page' : 'border-ink-3/50 text-transparent')}
          >
            <IconCheck size={16} strokeWidth={3} />
          </button>
          <span className="min-w-0 flex-1">
            <span className={cx('block truncate text-[17px]', s.checked && 'text-ink-3 line-through')}>{s.name}</span>
            {!s.checked && (s.amount || p) && (
              <span className="block truncate text-[15px] text-ink-2">{[s.amount ? fmtAmount(s.amount, s.unit ?? 'g') : null, p ? `noch da: ${remainingText(p)}` : null].filter(Boolean).join(' · ')}</span>
            )}
          </span>
        </div>
      </SwipeRow>
    )
  }

  return (
    <Screen
      back="/food/pantry"
      title="Einkaufsliste"
      actions={
        openItems.length > 0 && (
          <IconButton label="Liste teilen" onClick={() => void share()}>
            <IconShareUp size={20} />
          </IconButton>
        )
      }
    >
      <HouseholdLine />
      <form
        className="mt-1 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="z. B. Nudeln"
          enterKeyHint="done"
          aria-label="Neuer Eintrag"
          className="min-h-[52px] min-w-0 flex-1 rounded-2xl bg-fill px-4 text-ink outline-none placeholder:text-ink-3"
        />
        <IconButton label="Hinzufügen" variant="fill" className="size-[52px]" type="submit" disabled={!text.trim()}>
          <IconPlus size={22} strokeWidth={2.4} />
        </IconButton>
      </form>

      {list && !list.length && (
        <EmptyState icon={<IconCart size={30} />} title="Nichts zu kaufen">
          Was im Vorrat zur Neige geht, kommt von selbst auf die Liste.
        </EmptyState>
      )}

      {openItems.length > 0 && (
        <>
          <SectionTitle>{count(openItems.length, 'Eintrag', 'Einträge')}</SectionTitle>
          <div className="card divide-y divide-line overflow-hidden !p-0">
            {openItems.map((s) => (
              <Row key={s.id} s={s} />
            ))}
          </div>
        </>
      )}

      {done.length > 0 && (
        <>
          <SectionTitle
            action={
              <Button variant="ghost" size="sm" onClick={() => void remove(done.map((s) => s.id), 'Erledigte gelöscht')}>
                Leeren
              </Button>
            }
          >
            Erledigt
          </SectionTitle>
          <div className="card divide-y divide-line overflow-hidden !p-0">
            {done.map((s) => (
              <Row key={s.id} s={s} />
            ))}
          </div>
        </>
      )}
    </Screen>
  )
}
