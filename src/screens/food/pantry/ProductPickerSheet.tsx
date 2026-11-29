// Pick the product for a receipt line or the pantry: the own foods and the food list
// first (instant, offline), and Open Food Facts on request, with brand and package size.

import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { searchProducts } from '../../../adapters/openFoodFacts'
import { db, type Food } from '../../../db'
import { fmtInt } from '../../../lib/format'
import { buildFoodIndex, searchFoods } from '../../../lib/foodSearch'
import { fmtAmount } from '../../../lib/pantry'
import type { NewFood } from '../../../store/foods'
import { IconSearch } from '../../../ui/icons'
import { Button, Sheet, Spinner } from '../../../ui/kit'

function Row({ title, sub, kcal, onClick }: { title: string; sub: string; kcal: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press-row flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px]">{title}</span>
        {sub && <span className="block truncate text-[15px] text-ink-2">{sub}</span>}
      </span>
      <span className="shrink-0 text-[15px] tabular-nums text-ink-2">{fmtInt(kcal)} kcal</span>
    </button>
  )
}

const sizeOf = (p: Pick<Food, 'packageAmount' | 'packageUnit'>) => (p.packageAmount ? fmtAmount(p.packageAmount, p.packageUnit ?? 'g') : '')

interface PickerProps {
  open: boolean
  title: string
  initialQuery?: string
  onPickFood: (f: Food) => void
  onPickProduct?: (p: NewFood) => void
  onClose: () => void
}

/** Mounted fresh on every opening, so it starts from the line's own text. */
export function ProductPickerSheet(props: PickerProps) {
  return props.open ? <Picker {...props} /> : null
}

function Picker({ open, title, initialQuery = '', onPickFood, onPickProduct, onClose }: PickerProps) {
  const [q, setQ] = useState(initialQuery)
  const [online, setOnline] = useState<{ query: string; busy: boolean; rows: NewFood[] } | null>(null)
  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const index = useMemo(() => (foods?.length ? buildFoodIndex(foods) : null), [foods])
  const byId = useMemo(() => new Map((foods ?? []).map((f) => [f.id, f])), [foods])
  const local = useMemo(() => {
    if (!q.trim() || !index) return []
    return searchFoods(index, q, new Map(), 25)
      .map((id) => byId.get(id))
      .filter((f): f is Food => !!f)
  }, [q, index, byId])

  const searchOnline = async () => {
    const query = q.trim()
    if (query.length < 3) return
    setOnline({ query, busy: true, rows: [] })
    const rows = await searchProducts(query)
    setOnline((cur) => (cur?.query === query ? { query, busy: false, rows } : cur))
  }

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="relative">
        <IconSearch size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
          placeholder="Name oder Marke"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onPickProduct && void searchOnline()}
          className="min-h-[52px] w-full rounded-2xl bg-fill pl-12 pr-4 text-ink outline-none placeholder:text-ink-3"
        />
      </div>

      {local.length > 0 && (
        <>
          <p className="mb-1.5 mt-5 px-1 text-[15px] font-semibold text-ink-2">Deine Lebensmittel</p>
          <div className="card divide-y divide-line overflow-hidden !p-0">
            {local.map((f) => (
              <Row key={f.id} title={f.name} sub={[f.brand, sizeOf(f)].filter(Boolean).join(' · ')} kcal={f.per100.kcal} onClick={() => onPickFood(f)} />
            ))}
          </div>
        </>
      )}
      {q.trim() && !local.length && <p className="px-1 pt-5 text-[15px] text-ink-2">Nichts in deinen Lebensmitteln gefunden.</p>}

      {onPickProduct && (
        <div className="mt-5">
          {online && !online.busy && (
            <>
              <p className="mb-1.5 px-1 text-[15px] font-semibold text-ink-2">Open Food Facts</p>
              {online.rows.length ? (
                <div className="card divide-y divide-line overflow-hidden !p-0">
                  {online.rows.map((p) => (
                    <Row key={p.barcode ?? p.name} title={p.name} sub={[p.brand, sizeOf(p)].filter(Boolean).join(' · ')} kcal={p.per100.kcal} onClick={() => onPickProduct(p)} />
                  ))}
                </div>
              ) : (
                <p className="px-1 text-[15px] text-ink-2">Keine Treffer mit vollständigen Nährwerten. Andere Schreibweise versuchen oder den Barcode scannen.</p>
              )}
            </>
          )}
          {online?.busy ? (
            <p className="flex items-center justify-center gap-2 py-3 text-[15px] text-ink-2">
              <Spinner className="size-4" /> Suche bei Open Food Facts …
            </p>
          ) : (
            <Button block variant="secondary" className="mt-3" disabled={q.trim().length < 3} onClick={() => void searchOnline()}>
              <IconSearch size={18} /> Bei Open Food Facts suchen
            </Button>
          )}
        </div>
      )}
    </Sheet>
  )
}
