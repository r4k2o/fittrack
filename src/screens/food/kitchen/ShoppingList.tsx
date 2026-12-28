// The shopping list: what the chosen dishes need, by aisle, plus whatever the user writes
// down. A tap ticks a line off. What a kitchen usually has is folded away at the end.

import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { shareText } from '../../../adapters/share'
import { AISLES } from '../../../data/shop'
import { useSetting } from '../../../hooks'
import { listAsText, type ShopLine } from '../../../lib/shopping'
import { addOwnItem, clearOwnDone, removeOwnItem, setBought, setStaple, shoppingNow, toggleOwnItem } from '../../../store/menu'
import { IconBox, IconCart, IconChevronDown, IconPlus, IconShare, IconTrash } from '../../../ui/icons'
import { Button, CheckMark, cx, EmptyState, Group, IconButton, SwipeRow, TextInput } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'

function Line({ done, label, detail, amount, onToggle }: { done: boolean; label: string; detail?: string; amount?: string; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={done} onClick={onToggle} className="press-row flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left">
      <CheckMark on={done} />
      <span className={cx('min-w-0 flex-1', done && 'text-ink-2')}>
        <span className={cx('block text-base leading-snug', done && 'line-through')}>{label}</span>
        {detail && <span className="block truncate text-footnote text-ink-2">{detail}</span>}
      </span>
      {amount && <span className="max-w-[45%] shrink-0 text-right text-subhead tabular-nums text-ink-2">{amount}</span>}
    </button>
  )
}

const Heading = ({ children }: { children: ReactNode }) => <h2 className="mb-2 mt-6 px-1 text-subhead font-semibold text-ink-2">{children}</h2>

export function ShoppingList({ today, onChoose }: { today: string; onChoose: () => void }) {
  const toast = useToast()
  const lines = useLiveQuery(() => shoppingNow(today), [today])
  const own = useSetting('shoppingOwn')
  const [text, setText] = useState('')
  const [pantryOpen, setPantryOpen] = useState(false)
  if (!lines || !own) return null

  const open = lines.filter((l) => !l.done)
  const shop = open.filter((l) => l.aisle !== 'Vorrat')
  const pantry = open.filter((l) => l.aisle === 'Vorrat')
  const done = lines.filter((l) => l.done)
  const ownOpen = own.filter((i) => !i.done)
  const ownDone = own.filter((i) => i.done)

  const tick = (l: ShopLine) => {
    haptic()
    void setBought(l.foodId, !l.done, today)
  }
  const add = async () => {
    if (!text.trim()) return
    haptic()
    await addOwnItem(text)
    setText('')
  }
  const share = async () => {
    const r = await shareText(listAsText(lines, ownOpen.map((i) => i.name)), 'Einkaufsliste')
    if (r === 'copied') toast({ message: 'Liste kopiert' })
    if (r === 'failed') toast({ message: 'Teilen hat nicht geklappt' })
  }
  const row = (l: ShopLine) => (
    <SwipeRow
      key={`${l.foodId}-${l.done}`}
      actions={[
        l.aisle === 'Vorrat'
          ? { label: 'Einkaufen', name: `${l.label} auf die Einkaufsliste`, icon: <IconCart size={18} />, tone: 'neutral', onClick: () => setStaple(l.foodId, false) }
          : { label: 'Immer da', name: `${l.label} ist immer da`, icon: <IconBox size={18} />, tone: 'neutral', onClick: () => setStaple(l.foodId, true) },
      ]}
    >
      <Line done={l.done} label={l.label} detail={l.dishes.join(', ')} amount={l.amount} onToggle={() => tick(l)} />
    </SwipeRow>
  )

  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <TextInput value={text} placeholder="Etwas dazuschreiben" aria-label="Etwas auf die Einkaufsliste schreiben" enterKeyHint="done" onChange={(e) => setText(e.target.value)} />
        {text.trim() ? (
          <IconButton label="Hinzufügen" variant="fill" type="submit" className="!size-12">
            <IconPlus size={20} />
          </IconButton>
        ) : (
          (shop.length > 0 || ownOpen.length > 0) && (
            <IconButton label="Liste teilen" variant="fill" className="!size-12" onClick={() => void share()}>
              <IconShare size={20} />
            </IconButton>
          )
        )}
      </form>

      {!lines.length && !own.length && (
        <>
          <EmptyState icon={<IconCart size={28} />} title="Noch nichts zu kaufen">
            Such dir Gerichte aus, dann steht hier, was du dafür brauchst.
          </EmptyState>
          <Button block size="lg" onClick={onChoose}>
            Gerichte aussuchen
          </Button>
        </>
      )}

      {ownOpen.length > 0 && (
        <>
          <Heading>Dazugeschrieben</Heading>
          <Group>
            {ownOpen.map((i) => (
              <SwipeRow key={i.id} full actions={[{ label: 'Löschen', name: `${i.name} löschen`, icon: <IconTrash size={18} />, tone: 'danger', onClick: () => removeOwnItem(i.id) }]}>
                <Line done={false} label={i.name} onToggle={() => (haptic(), void toggleOwnItem(i.id))} />
              </SwipeRow>
            ))}
          </Group>
        </>
      )}
      {AISLES.filter((a) => a !== 'Vorrat').map((aisle) => {
        const here = shop.filter((l) => l.aisle === aisle)
        return (
          here.length > 0 && (
            <section key={aisle}>
              <Heading>{aisle}</Heading>
              <Group>{here.map(row)}</Group>
            </section>
          )
        )
      })}
      {shop.length === 0 && ownOpen.length === 0 && done.length + ownDone.length > 0 && <p className="mt-6 text-center text-title3">Alles eingekauft</p>}

      {pantry.length > 0 && (
        <section className="mt-6">
          <button type="button" aria-expanded={pantryOpen} onClick={() => setPantryOpen(!pantryOpen)} className="press flex min-h-[52px] w-full items-center gap-3 rounded-card bg-fill px-4 text-left">
            <IconBox size={20} className="shrink-0 text-ink-2" />
            <span className="min-w-0 flex-1 py-2">
              <span className="block text-base">Hast du vermutlich da</span>
              <span className="block truncate text-subhead text-ink-2">{pantry.map((l) => l.label).join(', ')}</span>
            </span>
            <IconChevronDown size={18} className={cx('shrink-0 text-ink-3 transition-transform', pantryOpen && 'rotate-180')} />
          </button>
          {pantryOpen && (
            <>
              <Group className="mt-2">{pantry.map(row)}</Group>
              <p className="mt-2 px-1 text-footnote text-ink-2">Fehlt etwas? Nach links wischen, dann kommt es auf die Liste.</p>
            </>
          )}
        </section>
      )}

      {done.length + ownDone.length > 0 && (
        <section>
          <Heading>Im Wagen</Heading>
          <Group>
            {done.map(row)}
            {ownDone.map((i) => (
              <Line key={i.id} done label={i.name} onToggle={() => (haptic(), void toggleOwnItem(i.id))} />
            ))}
          </Group>
          {ownDone.length > 0 && (
            <Button block variant="secondary" className="mt-2" onClick={() => void clearOwnDone()}>
              Dazugeschriebenes aufräumen
            </Button>
          )}
        </section>
      )}
    </>
  )
}
