// Barcode to product: camera preview with a framing box → decoder → the user's foods
// first (a product scanned once works offline) → Open Food Facts on a miss, or without a
// network the products in the app →
// confirmation card. From the food page it goes on to the portion screen; a recipe takes
// the product as an ingredient. A product nobody knows can be added by hand once; it is
// saved with its barcode.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Food, Meal } from '../../db'
import { detectBarcode, detectInFile } from '../../adapters/barcode'
import { openScanCamera, pauseScanCamera } from '../../adapters/scanCamera'
import { fetchProduct } from '../../adapters/openFoodFacts'
import { useToday } from '../../hooks'
import { normalizeBarcode } from '../../lib/barcode'
import { count, fmt1, fmt2, fmtInt } from '../../lib/format'
import { checkEnergy } from '../../lib/macros'
import { itemKcal, itemName, useBasket } from '../../store/basket'
import { mealForNow } from '../../store/diary'
import { findByBarcode, saveFood, type NewFood } from '../../store/foods'
import { loadProducts, productInput } from '../../store/products'
import { IconBolt, IconCamera, IconKeyboard, IconX } from '../../ui/icons'
import { Button, cx, Notice, Sheet, Spinner, TextInput } from '../../ui/kit'
import { useToast } from '../../ui/toast'
import { PortionSheet } from './PortionSheet'

type Phase =
  | { kind: 'starting' }
  | { kind: 'scanning' }
  | { kind: 'noCamera'; reason: string }
  | { kind: 'lookup'; code: string }
  | { kind: 'product'; food: NewFood }
  | { kind: 'done' }
  | { kind: 'notFound'; code: string; name?: string; brand?: string }
  | { kind: 'error'; code: string; message: string }

/** What the food form starts from when a product is unknown or needs a correction. */
export interface FormStart {
  barcode?: string
  name?: string
  brand?: string
  draft?: NewFood
}

/** The camera view. `onFood` gets the product and a way to scan again. */
export function ScanView({ onFood, onForm, onClose, above, children }: { onFood: (food: Food, again: () => void) => void; onForm: (start: FormStart) => void; onClose: () => void; above?: ReactNode; children?: ReactNode }) {
  const toast = useToast()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | undefined>(undefined)
  const scanning = useRef(false)
  const [phase, setPhase] = useState<Phase>({ kind: 'starting' })
  const [torch, setTorch] = useState({ supported: false, on: false })
  const [manualOpen, setManualOpen] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  // the pack just read is often still in front of the camera when it opens again
  const last = useRef({ code: '', until: 0 })

  const stopCamera = useCallback(() => {
    scanning.current = false
    window.clearTimeout(timerRef.current)
    if (videoRef.current) videoRef.current.srcObject = null
    if (streamRef.current) pauseScanCamera()
    streamRef.current = null
  }, [])

  // the callbacks may change between renders without restarting the camera
  const done = useRef<(food: Food) => void>(() => undefined)

  const lookup = useCallback(
    async (code: string) => {
      stopCamera()
      last.current.code = code
      setPhase({ kind: 'lookup', code })
      const local = await findByBarcode(code)
      if (local) {
        done.current(local)
        return
      }
      const res = await fetchProduct(code)
      // the values on the pack may be newer online; without a network the ones in the app do
      const known = res.status === 'found' ? undefined : await loadProducts().then((p) => p.byBarcode.get(code), () => undefined)
      if (res.status === 'found') setPhase({ kind: 'product', food: res.food })
      else if (known) setPhase({ kind: 'product', food: productInput(known) })
      else if (res.status === 'incomplete') setPhase({ kind: 'notFound', code, name: res.partial.name, brand: res.partial.brand })
      else if (res.status === 'notFound') setPhase({ kind: 'notFound', code })
      else setPhase({ kind: 'error', code, message: res.message })
    },
    [stopCamera],
  )

  /** Decodes only the framing box: faster, and fewer stray reads from the edges. */
  const scanFrame = useCallback(async function scan(): Promise<void> {
    const video = videoRef.current
    if (!video || !scanning.current) return
    if (video.readyState >= 2 && video.videoWidth > 0) {
      const vw = video.videoWidth
      const vh = video.videoHeight
      const w = Math.round(vw * 0.8)
      const h = Math.round(Math.min(vw * 0.45, vh * 0.6))
      const scale = Math.min(1, 960 / w)
      canvasRef.current ??= document.createElement('canvas')
      const canvas = canvasRef.current
      canvas.width = Math.round(w * scale)
      canvas.height = Math.round(h * scale)
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx?.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
      try {
        const found = await detectBarcode(canvas)
        if (found && scanning.current && !(found.code === last.current.code && Date.now() < last.current.until)) {
          void lookup(found.code)
          return
        }
      } catch {
        // a frame that fails to decode is simply skipped
      }
    }
    if (scanning.current) timerRef.current = window.setTimeout(() => void scan(), 120)
  }, [lookup])

  const startCamera = useCallback(
    async (isCancelled: () => boolean) => {
      setPhase({ kind: 'starting' })
      if (!navigator.mediaDevices?.getUserMedia) {
        setPhase({
          kind: 'noCamera',
          reason: window.isSecureContext ? 'Dieser Browser gibt keinen Kamerazugriff.' : 'Die Live-Kamera geht nur über die https://-Adresse der App.',
        })
        return
      }
      try {
        const stream = await openScanCamera()
        if (isCancelled()) {
          pauseScanCamera()
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        await video.play().catch(() => undefined)
        const caps = stream.getVideoTracks()[0]?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined
        setTorch({ supported: !!caps?.torch, on: false })
        setPhase({ kind: 'scanning' })
        scanning.current = true
        void scanFrame()
      } catch (e) {
        const name = (e as Error).name
        setPhase({
          kind: 'noCamera',
          reason: name === 'NotAllowedError' ? 'Kamerazugriff abgelehnt. Mach stattdessen ein Foto vom Barcode, das geht ohne Erlaubnis.' : 'Die Kamera ließ sich nicht starten.',
        })
      }
    },
    [scanFrame],
  )

  useEffect(() => {
    let cancelled = false
    void startCamera(() => cancelled)
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [startCamera, stopCamera])

  const restart = () => {
    last.current.until = Date.now() + 3000
    void startCamera(() => false)
  }
  useEffect(() => {
    done.current = (food) => {
      setPhase({ kind: 'done' })
      onFood(food, restart)
    }
  })

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    const on = !torch.on
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
      setTorch({ supported: true, on })
    } catch {
      setTorch({ supported: false, on: false })
    }
  }

  const fromPhoto = async (file: File | undefined) => {
    if (!file) return
    stopCamera()
    setPhase({ kind: 'lookup', code: '' })
    const found = await detectInFile(file).catch(() => null)
    if (found) void lookup(found.code)
    else {
      toast({ message: 'Kein Barcode im Foto gefunden. Näher ran, gerade halten, gutes Licht.' })
      setPhase({ kind: 'noCamera', reason: 'Neues Foto machen oder den Code eintippen.' })
    }
  }

  const submitManual = () => {
    const code = normalizeBarcode(manualCode)
    if (!code) return
    setManualOpen(false)
    setManualCode('')
    void lookup(code)
  }

  const confirmProduct = async (food: NewFood) => done.current(await saveFood(food))

  const product = phase.kind === 'product' ? phase.food : null
  const energy = product ? checkEnergy(product.per100) : null
  const manualValid = !!normalizeBarcode(manualCode)

  return (
    <div className="fixed inset-0 z-40 bg-black text-white">
      <video ref={videoRef} playsInline muted autoPlay className={cx('absolute inset-0 size-full object-cover', phase.kind !== 'scanning' && 'opacity-30')} />

      {/* framing box: everything outside it is dimmed; corner brackets mark the target */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="relative aspect-[16/9] w-[80%] max-w-md rounded-card shadow-[0_0_0_200vmax_rgba(0,0,0,0.55)]">
          {(['left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-[28px]', 'right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-[28px]', 'bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-[28px]', 'bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-[28px]'] as const).map((c) => (
            <span key={c} className={cx('absolute size-10 transition-colors', c, phase.kind === 'scanning' ? 'border-white' : 'border-white/30')} />
          ))}
          {phase.kind === 'scanning' && <div className="absolute inset-x-8 top-1/2 h-[3px] -translate-y-1/2 animate-pulse rounded-full bg-[var(--brand)] shadow-[0_0_18px_var(--brand)]" />}
        </div>
      </div>

      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-3 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <button type="button" aria-label="Scanner schließen" onClick={onClose} className="press flex size-12 items-center justify-center rounded-full bg-white/15 backdrop-blur-xl">
          <IconX />
        </button>
        {torch.supported && (
          <button type="button" aria-label="Taschenlampe" aria-pressed={torch.on} onClick={toggleTorch} className={cx('press flex size-12 items-center justify-center rounded-full backdrop-blur-xl', torch.on ? 'bg-white text-black' : 'bg-white/15')}>
            <IconBolt />
          </button>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <p className="mb-4 min-h-6 text-center text-subhead text-white/85">
          {phase.kind === 'starting' && 'Kamera startet …'}
          {phase.kind === 'scanning' && 'Barcode in den Rahmen halten'}
          {phase.kind === 'lookup' && (
            <span className="inline-flex items-center gap-2">
              <Spinner className="size-4" /> {phase.code ? `Suche ${phase.code} …` : 'Lese das Foto …'}
            </span>
          )}
          {phase.kind === 'noCamera' && phase.reason}
        </p>
        {above}
        <div className="mx-auto grid max-w-md grid-cols-2 gap-2">
          <button type="button" onClick={() => setManualOpen(true)} className="press flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-white/15 font-semibold backdrop-blur-xl active:bg-white/25">
            <IconKeyboard size={20} /> Code eintippen
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="press flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-white/15 font-semibold backdrop-blur-xl active:bg-white/25">
            <IconCamera size={20} /> Foto machen
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void fromPhoto(e.target.files?.[0])} />
      </div>

      <Sheet open={manualOpen} onClose={() => setManualOpen(false)} title="Barcode eintippen">
        <div className="space-y-3 pb-2 pt-1 text-ink">
          <TextInput
            inputMode="numeric"
            autoFocus
            placeholder="8, 12 oder 13 Ziffern"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value.replace(/\D/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && submitManual()}
          />
          {manualCode.length >= 8 && !manualValid && <p className="text-subhead text-danger">Die Prüfziffer passt nicht. Bitte die Nummer prüfen.</p>}
          <Button block size="lg" disabled={!manualValid} onClick={submitManual}>
            Suchen
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={phase.kind === 'product'}
        onClose={restart}
        title="Ist das das Produkt?"
        footer={
          product && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => onForm({ draft: product })}>
                Erst bearbeiten
              </Button>
              <Button className="flex-1" size="lg" onClick={() => void confirmProduct(product)}>
                Bestätigen
              </Button>
            </div>
          )
        }
      >
        {product && (
          <div className="space-y-3 text-ink">
            <div>
              <p className="text-title3">{product.name}</p>
              <p className="text-subhead text-ink-2">{[product.brand, product.barcode].filter(Boolean).join(' · ')}</p>
            </div>
            <table className="w-full text-subhead tabular-nums">
              <caption className="pb-1 text-left text-footnote font-semibold text-ink-2">Pro 100 g</caption>
              <tbody className="divide-y divide-line">
                {[
                  ['Energie', `${fmtInt(product.per100.kcal)} kcal`],
                  ['Eiweiß', `${fmt1(product.per100.protein)} g`],
                  ['Kohlenhydrate', `${fmt1(product.per100.carbs)} g`],
                  ['davon Zucker', product.per100.sugar != null ? `${fmt1(product.per100.sugar)} g` : null],
                  ['Fett', `${fmt1(product.per100.fat)} g`],
                  ['davon gesättigt', product.per100.satFat != null ? `${fmt1(product.per100.satFat)} g` : null],
                  ['Ballaststoffe', product.per100.fibre != null ? `${fmt1(product.per100.fibre)} g` : null],
                  ['Salz', product.per100.salt != null ? `${fmt2(product.per100.salt)} g` : null],
                ]
                  .filter((r) => r[1] != null)
                  .map(([k, val]) => (
                    <tr key={k}>
                      <td className="py-2 text-ink-2">{k}</td>
                      <td className="py-2 text-right font-semibold">{val}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {energy && !energy.ok && (
              <Notice tone="warn">
                  Die angegebenen {fmtInt(product.per100.kcal)} kcal passen nicht zu den Makros ({fmtInt(energy.computedKcal)} kcal). Gemeinschaftsdaten können falsch sein: mit dem Etikett vergleichen oder „Erst bearbeiten“ tippen.
                </Notice>
            )}
            <p className="text-footnote text-ink-2">Produktdaten von Open Food Facts, unter der Open Database License.</p>
          </div>
        )}
      </Sheet>

      <Sheet
        open={phase.kind === 'notFound' || phase.kind === 'error'}
        onClose={restart}
        title={phase.kind === 'error' ? 'Suche fehlgeschlagen' : 'Produkt nicht gefunden'}
        footer={
          (phase.kind === 'notFound' || phase.kind === 'error') && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={restart}>
                Neu scannen
              </Button>
              <Button className="flex-1" size="lg" onClick={() => onForm({ barcode: phase.code, ...(phase.kind === 'notFound' ? { name: phase.name, brand: phase.brand } : {}) })}>
                Selbst hinzufügen
              </Button>
            </div>
          )
        }
      >
        <div className="pb-2 text-subhead text-ink">
          {phase.kind === 'notFound' &&
            (phase.name ? (
              <p>
                Für <b>{phase.name}</b> fehlen die Nährwerte. Trag sie einmal vom Etikett ein, danach reicht das Scannen.
              </p>
            ) : (
              <p>
                Diesen Barcode kennt noch niemand. Trag das Produkt einmal vom Etikett ein, danach reicht das Scannen.
              </p>
            ))}
          {phase.kind === 'error' && <p>{phase.message}</p>}
        </div>
      </Sheet>

      {children}
    </div>
  )
}

/** The scanner as its own page: the product goes to the portion screen and the diary. */
export default function Scanner() {
  const navigate = useNavigate()
  const today = useToday()
  const [params] = useSearchParams()
  const meal = (params.get('meal') as Meal | null) ?? mealForNow()
  const date = params.get('d') ?? today
  const [found, setFound] = useState<{ food: Food; again: () => void } | null>(null)
  const basket = useBasket(date)
  const latest = basket.at(-1)

  const form = ({ draft, barcode, name, brand }: FormStart) => {
    const q = new URLSearchParams({ meal, ...(date !== today ? { d: date } : {}), ...(barcode ? { barcode } : {}), ...(name ? { name } : {}), ...(brand ? { brand } : {}) })
    navigate(`/food/new?${q}`, { replace: true, ...(draft ? { state: { draft } } : {}) })
  }

  return (
    <ScanView
      onFood={(food, again) => setFound({ food, again })}
      onForm={form}
      onClose={() => navigate(-1)}
      above={
        latest && (
          <button type="button" onClick={() => navigate(-1)} className="press animate-rise mx-auto mb-2 flex w-full max-w-md items-center gap-3 rounded-3xl bg-white py-2.5 pl-4 pr-2.5 text-left text-black">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{itemName(latest)} dabei</span>
              <span className="block truncate text-subhead tabular-nums text-black/60">
                {count(basket.length, 'Lebensmittel', 'Lebensmittel')} · {fmtInt(basket.reduce((n, i) => n + itemKcal(i), 0))} kcal
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-black px-4 py-2 text-subhead font-semibold text-white">Fertig</span>
          </button>
        )
      }
    >
      <PortionSheet
        open={!!found}
        food={found?.food ?? null}
        date={date}
        meal={meal}
        source="barcode"
        collect
        onClose={() => {
          setFound(null)
          found?.again()
        }}
        onDone={() => {
          setFound(null)
          found?.again()
        }}
      />
    </ScanView>
  )
}
