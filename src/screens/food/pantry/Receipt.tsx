// Receipt photo to pantry. Capture: one or more photos of one receipt, read by the
// user's own model. Review: every line with the product found for it; unsure lines
// first, each fixable by search or barcode; "Fertig" puts the ticked ones into the
// pantry. The product search keeps running while the person already checks.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { aiConfig, readReceiptPhotos } from '../../../adapters/vision'
import { db, type Food } from '../../../db'
import { useObjectUrl } from '../../../hooks'
import { kitchen, type MatchSource, type ReceiptLine } from '../../../kitchen/db'
import { formatDayMonth } from '../../../lib/dates'
import { count, fmt1, fmtEuro, fmtInt } from '../../../lib/format'
import { fmtAmount, lineAmount } from '../../../lib/pantry'
import { SURE_MATCH } from '../../../lib/receipt'
import type { NewFood } from '../../../store/foods'
import { applyReceipt, chooseCandidate, chooseProduct, createReceipt, deleteReceipt, isMatching, lineProduct, matchReceipt, setLine } from '../../../store/receipts'
import { IconAlert, IconBarcode, IconCamera, IconCheck, IconImage, IconReceipt, IconSearch, IconTrash, IconX } from '../../../ui/icons'
import { Button, Card, cx, EmptyState, Field, IconButton, Notice, NumberInput, Screen, SectionTitle, Sheet, Spinner, Stepper, StickyFooter, Toggle } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'
import { ProductPickerSheet } from './ProductPickerSheet'

export default function Receipt() {
  const { id } = useParams()
  return id ? <ReceiptReview id={id} /> : <ReceiptCapture />
}

// ---- capture ------------------------------------------------------------------------

function Thumb({ blob, onRemove, n }: { blob: Blob; onRemove: () => void; n: number }) {
  const url = useObjectUrl(blob)
  return (
    <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-fill">
      {url && <img src={url} alt={`Foto ${n}`} className="size-full object-cover" />}
      <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 text-[13px] font-semibold leading-6 text-white">{n}</span>
      <button type="button" aria-label={`Foto ${n} entfernen`} onClick={onRemove} className="press absolute right-1.5 top-1.5 flex size-8 items-center justify-center rounded-full bg-black/55 text-white">
        <IconX size={16} />
      </button>
    </div>
  )
}

function ReceiptCapture() {
  const navigate = useNavigate()
  const cfg = useLiveQuery(async () => (await aiConfig()) ?? null, [])
  const [photos, setPhotos] = useState<Blob[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const camera = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLInputElement>(null)

  const add = (files: FileList | null) => {
    if (!files?.length) return
    setError(null)
    setPhotos((cur) => [...cur, ...Array.from(files)].slice(0, 6))
  }

  const read = async () => {
    if (!cfg || !photos.length) return
    setBusy(true)
    setError(null)
    try {
      const result = await readReceiptPhotos(cfg, photos)
      if (!result.lines.length) {
        setError('Auf dem Foto wurde kein Kassenbon erkannt. Den ganzen Bon gerade und hell fotografieren.')
        return
      }
      const r = await createReceipt(result)
      void matchReceipt(r.id)
      haptic('success')
      navigate(`/food/receipt/${r.id}`, { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen back="/food/pantry" title="Kassenbon" bottomPad={false} className="pb-40">
      {cfg === null && (
        <Notice tone="warn" className="mt-2">
          Zum Lesen des Bons braucht die App einen KI-Zugang (z. B. Google Gemini, kostenlos).{' '}
          <button type="button" className="font-semibold underline" onClick={() => navigate('/more/ai')}>
            KI einrichten
          </button>
          . Ohne KI kannst du Produkte per Barcode in den Vorrat scannen.
        </Notice>
      )}

      {!photos.length ? (
        <Card className="mt-2">
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
              <IconReceipt size={24} />
            </span>
            <p className="text-[17px] font-semibold">So klappt es am besten</p>
          </div>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[17px] text-ink-2">
            <li>Bon glatt auf eine dunkle Fläche legen.</li>
            <li>Von oben fotografieren, mit gutem Licht, der ganze Bon im Bild.</li>
            <li>Langer Bon: mehrere Fotos von oben nach unten.</li>
          </ol>
        </Card>
      ) : (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <Thumb key={i} blob={p} n={i + 1} onRemove={() => setPhotos((cur) => cur.filter((_, j) => j !== i))} />
          ))}
          {photos.length < 6 && (
            <button type="button" onClick={() => camera.current?.click()} className="press flex aspect-[3/4] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-line text-[15px] font-semibold text-ink-2">
              <IconCamera size={24} />
              Weiteres Foto
            </button>
          )}
        </div>
      )}

      {error && (
        <Notice tone="danger" className="mt-4">
          {error}
        </Notice>
      )}
      {busy && (
        <div className="mt-6 flex flex-col items-center gap-3 text-center text-[17px] text-ink-2">
          <Spinner />
          <p>Lese den Bon … das kann bis zu einer Minute dauern.</p>
        </div>
      )}

      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => add(e.target.files)} />
      <input ref={library} type="file" accept="image/*" multiple className="hidden" onChange={(e) => add(e.target.files)} />

      <StickyFooter>
        {photos.length ? (
          <>
            <Button variant="secondary" size="lg" disabled={busy} onClick={() => library.current?.click()} aria-label="Aus Fotos wählen">
              <IconImage size={20} />
            </Button>
            <Button className="flex-1" size="lg" disabled={!cfg || busy} onClick={() => void read()}>
              {busy ? 'Lese …' : `Bon lesen${photos.length > 1 ? ` (${photos.length} Fotos)` : ''}`}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" size="lg" onClick={() => library.current?.click()} aria-label="Aus Fotos wählen">
              <IconImage size={20} />
            </Button>
            <Button className="flex-1" size="lg" disabled={cfg === null} onClick={() => camera.current?.click()}>
              <IconCamera size={20} /> Foto aufnehmen
            </Button>
          </>
        )}
      </StickyFooter>
    </Screen>
  )
}

// ---- review -------------------------------------------------------------------------

const SOURCE_TEXT: Record<MatchSource, string> = {
  memory: 'Gelernt von einem früheren Bon',
  local: 'Aus deinen Lebensmitteln',
  list: 'Aus der Lebensmittelliste',
  off: 'Gefunden bei Open Food Facts',
  barcode: 'Per Barcode gewählt',
  manual: 'Von dir gewählt',
}

const BY_PERSON: ReadonlySet<MatchSource | null | undefined> = new Set(['manual', 'barcode', 'memory'])

function amountText(line: ReceiptLine, pkg: number | null | undefined): string {
  if (line.weightKg) return fmtAmount(line.weightKg * 1000, 'g')
  const unit = line.unit ?? 'g'
  if (!pkg) return line.qty > 1 ? `${line.qty} Stück · Menge fehlt` : 'Menge fehlt'
  return line.qty > 1 ? `${line.qty} × ${fmtAmount(pkg, unit)}` : fmtAmount(pkg, unit)
}

/** The printed line, with the count in front unless the receipt already prints it ("2 X SKYR"). */
function printed(line: ReceiptLine): string {
  const qty = line.qty > 1 && !/^\s*\d+\s*[x×*]/i.test(line.raw) ? `${line.qty} × ` : ''
  return `${qty}${line.raw}${line.price != null ? ` · ${fmtEuro(line.price)}` : ''}`
}

function needsCheck(line: ReceiptLine): boolean {
  if (!line.foodId && !line.candidate) return true
  if (BY_PERSON.has(line.matchedBy)) return false
  return (line.confidence ?? 0) < SURE_MATCH
}

function ReceiptReview({ id }: { id: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const receipt = useLiveQuery(async () => (await kitchen.receipts.get(id)) ?? null, [id])
  const foodIds = useMemo(() => [...new Set((receipt?.lines ?? []).map((l) => l.foodId).filter((f): f is string => !!f))], [receipt])
  const foods = useLiveQuery(async () => new Map((await db.foods.bulkGet(foodIds)).filter((f): f is Food => !!f).map((f) => [f.id, f])), [foodIds.join()])
  const [open, setOpen] = useState<number | null>(null)
  const [picker, setPicker] = useState<number | null>(null)
  const [showOut, setShowOut] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (receipt?.status === 'matching' && !isMatching(id)) void matchReceipt(id)
  }, [receipt?.status, id])

  if (receipt === undefined) return null
  if (receipt === null)
    return (
      <Screen back="/food/pantry" title="Kassenbon">
        <EmptyState icon={<IconReceipt size={30} />} title="Bon nicht gefunden">
          Er wurde schon übernommen oder verworfen.
        </EmptyState>
      </Screen>
    )

  const byIndex = receipt.lines.map((l, i) => ({ l, i }))
  const included = byIndex.filter((x) => x.l.include && x.l.kind === 'food')
  const check = included.filter((x) => needsCheck(x.l))
  const sure = included.filter((x) => !needsCheck(x.l))
  const out = byIndex.filter((x) => !x.l.include || x.l.kind !== 'food')
  const foodLines = byIndex.filter((x) => x.l.kind === 'food')
  const tried = foodLines.filter((x) => x.l.matchTried || BY_PERSON.has(x.l.matchedBy)).length
  const matching = receipt.status === 'matching'
  const missing = included.filter((x) => !x.l.foodId && !x.l.candidate).length
  const ready = included.length - missing
  const product = (l: ReceiptLine) => lineProduct(l, foods ?? new Map())
  const current = open != null ? receipt.lines[open] : null
  const done = receipt.status === 'done'

  const toggle = (i: number, include: boolean) => {
    haptic()
    void setLine(id, i, { include })
  }

  const finish = async () => {
    setBusy(true)
    try {
      const res = await applyReceipt(id)
      haptic('success')
      toast({ message: `${count(res.added, 'Produkt', 'Produkte')} im Vorrat${res.skipped ? ` · ${res.skipped} übersprungen` : ''}` })
      navigate('/food/pantry', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  const discard = async () => {
    const row = await kitchen.receipts.get(id)
    await deleteReceipt(id)
    navigate('/food/pantry', { replace: true })
    if (row) toast({ message: 'Bon verworfen', action: { label: 'Rückgängig', onClick: () => void kitchen.receipts.put(row) } })
  }

  const LineRow = ({ l, i }: { l: ReceiptLine; i: number }) => {
    const p = product(l)
    const searching = matching && !l.matchTried && !p
    const unsure = l.include && l.kind === 'food' && needsCheck(l) && !searching
    return (
      <div className="flex min-h-[64px] items-center gap-3 px-4 py-2.5">
        {l.kind === 'food' ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={l.include}
            aria-label={`${p?.name ?? l.raw} übernehmen`}
            onClick={() => toggle(i, !l.include)}
            className={cx('press flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors', l.include ? 'border-brand bg-brand text-page' : 'border-ink-3/50 text-transparent')}
          >
            <IconCheck size={16} strokeWidth={3} />
          </button>
        ) : (
          <span className="size-7 shrink-0" />
        )}
        <button type="button" onClick={() => setOpen(i)} className="press-row -my-2.5 min-w-0 flex-1 py-2.5 text-left">
          <span className={cx('block truncate text-[17px]', !p && 'text-ink-2')}>
            {p?.name ?? (searching ? 'Suche Produkt …' : l.kind === 'food' ? 'Kein Produkt gefunden' : l.kind === 'deposit' ? 'Pfand' : l.kind === 'discount' ? 'Rabatt' : 'Kein Lebensmittel')}
          </span>
          {p && l.kind === 'food' && <span className="block truncate text-[15px] text-ink-2">{[p.brand, amountText(l, l.packageAmount ?? p.packageAmount)].filter(Boolean).join(' · ')}</span>}
          <span className="block truncate font-mono text-[13px] uppercase tracking-tight text-ink-3">{printed(l)}</span>
        </button>
        {searching && <Spinner className="size-4 shrink-0 text-ink-3" />}
        {unsure && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-soft px-2 text-[13px] font-semibold leading-6 text-warn-ink">
            <IconAlert size={13} /> prüfen
          </span>
        )}
      </div>
    )
  }

  return (
    <Screen
      back="/food/pantry"
      title={receipt.store ? `Bon ${receipt.store}` : 'Kassenbon'}
      subtitle={receipt.date ? formatDayMonth(receipt.date) : undefined}
      bottomPad={false}
      className="pb-44"
      actions={
        <IconButton label="Bon verwerfen" onClick={() => void discard()}>
          <IconTrash size={20} />
        </IconButton>
      }
    >
      <Card className="mt-1">
        <p className="text-[15px] font-semibold text-ink-2">{[receipt.store, receipt.date ? formatDayMonth(receipt.date) : null].filter(Boolean).join(' · ') || 'Kassenbon'}</p>
        <p className="mt-1 text-[22px] font-bold tracking-tight">{count(foodLines.length, 'Lebensmittel', 'Lebensmittel')}</p>
        <p className="text-[17px] text-ink-2">
          {[receipt.total != null ? `Summe ${fmtEuro(receipt.total)}` : null, out.length ? `${out.length} nicht übernommen` : null].filter(Boolean).join(' · ')}
        </p>
        {matching && (
          <div className="mt-3">
            <div className="flex items-center gap-2 text-[15px] text-ink-2">
              <Spinner className="size-4" /> Suche Produkte … {tried} von {foodLines.length}
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fill-strong">
              <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${foodLines.length ? (tried / foodLines.length) * 100 : 0}%` }} />
            </div>
            <p className="mt-2 text-[15px] text-ink-2">Du kannst schon prüfen. Online-Suchen brauchen ein paar Sekunden pro Zeile.</p>
          </div>
        )}
        {done && (
          <Notice tone="ok" className="mt-3">
            Dieser Bon ist schon im Vorrat.
          </Notice>
        )}
      </Card>

      {check.length > 0 && (
        <>
          <SectionTitle>Bitte prüfen</SectionTitle>
          <div className="card divide-y divide-line overflow-hidden !p-0">
            {check.map(({ l, i }) => (
              <LineRow key={i} l={l} i={i} />
            ))}
          </div>
        </>
      )}
      {sure.length > 0 && (
        <>
          <SectionTitle>Erkannt</SectionTitle>
          <div className="card divide-y divide-line overflow-hidden !p-0">
            {sure.map(({ l, i }) => (
              <LineRow key={i} l={l} i={i} />
            ))}
          </div>
        </>
      )}
      {out.length > 0 && (
        <>
          <SectionTitle
            action={
              <Button variant="ghost" size="sm" onClick={() => setShowOut((v) => !v)}>
                {showOut ? 'Ausblenden' : 'Zeigen'}
              </Button>
            }
          >
            Nicht übernommen
          </SectionTitle>
          {showOut ? (
            <div className="card divide-y divide-line overflow-hidden !p-0">
              {out.map(({ l, i }) => (
                <LineRow key={i} l={l} i={i} />
              ))}
            </div>
          ) : (
            <p className="px-1 text-[15px] text-ink-2">{out.map(({ l }) => l.raw).join(', ')}</p>
          )}
        </>
      )}

      {!done && (
        <StickyFooter>
          <div className="flex w-full flex-col gap-2">
            {missing > 0 && !matching && <p className="text-center text-[15px] text-ink-2">{count(missing, 'Zeile', 'Zeilen')} ohne Produkt {missing === 1 ? 'wird' : 'werden'} übersprungen.</p>}
            <Button block size="lg" disabled={!ready || busy} onClick={() => void finish()}>
              {busy ? 'Übernehme …' : `Fertig · ${count(ready, 'Produkt', 'Produkte')} in den Vorrat`}
            </Button>
          </div>
        </StickyFooter>
      )}

      <LineSheet
        line={current}
        index={open}
        receiptId={id}
        product={current ? product(current) : null}
        onClose={() => setOpen(null)}
        onSearch={(i) => {
          setOpen(null)
          setPicker(i)
        }}
        onScan={(i) => navigate(`/food/scan?to=receipt&id=${id}&line=${i}`)}
      />

      <ProductPickerSheet
        open={picker != null}
        title="Produkt wählen"
        initialQuery={picker != null ? (receipt.lines[picker]?.guess?.name ?? receipt.lines[picker]?.raw ?? '') : ''}
        onClose={() => setPicker(null)}
        onPickFood={(f) => {
          if (picker != null) void chooseProduct(id, picker, f)
          setPicker(null)
          haptic('success')
        }}
        onPickProduct={(p: NewFood) => {
          if (picker != null) void chooseCandidate(id, picker, p)
          setPicker(null)
          haptic('success')
        }}
      />
    </Screen>
  )
}

function LineSheet({
  line,
  index,
  receiptId,
  product,
  onClose,
  onSearch,
  onScan,
}: {
  line: ReceiptLine | null
  index: number | null
  receiptId: string
  product: Pick<Food, 'name' | 'brand' | 'per100' | 'packageAmount' | 'packageUnit'> | null
  onClose: () => void
  onSearch: (i: number) => void
  onScan: (i: number) => void
}) {
  if (!line || index == null) return null
  const unit = line.unit ?? product?.packageUnit ?? 'g'
  const pkg = line.packageAmount ?? product?.packageAmount ?? null
  const total = lineAmount({ ...line, packageAmount: pkg, unit })
  const patch = (p: Partial<ReceiptLine>) => void setLine(receiptId, index, p)
  return (
    <Sheet open onClose={onClose} title={product?.name ?? 'Bonzeile'}>
      <div className="space-y-5 pb-1">
        <div className="rounded-2xl bg-fill px-4 py-3 font-mono text-[15px] uppercase">{printed(line)}</div>

        {line.kind === 'food' && product && (
          <div>
            <p className="text-[17px] font-semibold">{[product.brand, product.name].filter(Boolean).join(' · ')}</p>
            <p className="text-[15px] text-ink-2">
              {fmtInt(product.per100.kcal)} kcal · {fmt1(product.per100.protein)} g Eiweiß pro 100 {unit}
            </p>
            {line.matchedBy && <p className="mt-1 text-[15px] text-ink-2">{SOURCE_TEXT[line.matchedBy]}</p>}
          </div>
        )}

        {line.kind === 'food' && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => onSearch(index)}>
              <IconSearch size={18} /> Suchen
            </Button>
            <Button variant="secondary" onClick={() => onScan(index)}>
              <IconBarcode size={18} /> Barcode
            </Button>
          </div>
        )}

        {line.kind === 'food' &&
          (line.weightKg ? (
            <Field label="Gewicht">
              <NumberInput value={line.weightKg} onChange={(v) => v != null && v > 0 && patch({ weightKg: v })} unit="kg" ariaLabel="Gewicht" />
            </Field>
          ) : (
            <>
              <Field label="Anzahl" group>
                <Stepper value={line.qty} min={1} onChange={(n) => patch({ qty: Math.max(1, n) })} />
              </Field>
              <Field label="Packungsgröße" hint={total ? `Zusammen ${fmtAmount(total.amount, total.unit)}.` : 'Ohne Packungsgröße weiß der Vorrat nicht, wie viel da ist.'}>
                <NumberInput value={pkg} onChange={(v) => patch({ packageAmount: v && v > 0 ? v : null })} unit={unit} placeholder="z. B. 500" ariaLabel="Packungsgröße" />
              </Field>
            </>
          ))}

        <div className="card overflow-hidden !p-0">
          <Toggle
            checked={line.include}
            onChange={(v) => patch({ include: v, ...(v && line.kind !== 'food' ? { kind: 'food' as const } : {}) })}
            label="In den Vorrat übernehmen"
            hint={line.kind === 'food' ? undefined : 'Als Lebensmittel zählen'}
          />
        </div>
      </div>
    </Sheet>
  )
}
