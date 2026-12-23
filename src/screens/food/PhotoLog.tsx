// Meal photo to diary: the photo picked on the add screen is downscaled and sent to the
// user's own model, which lists foods with estimated grams and a confidence. Each item is
// matched to the local food list, whose values supply the macros. Every item has a gram
// stepper, low-confidence ones say "prüfen"; the meal is chosen last, then it is logged.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { aiConfig, analyzeMealPhoto } from '../../adapters/vision'
import { db, type DiaryEntry, type Food, type Meal } from '../../db'
import { useObjectUrl, useToday } from '../../hooks'
import { LOW_CONFIDENCE, matchItems, type MatchedItem } from '../../lib/ai'
import { relativeDay } from '../../lib/dates'
import { count, fmtInt } from '../../lib/format'
import { deleteEntries, logFood, MEAL_LABEL, MEALS, mealForNow } from '../../store/diary'
import { recipeFoods } from '../../store/recipes'
import { getSetting, setSetting } from '../../store/settings'
import { IconAlert, IconCamera, IconMinus, IconPlus, IconTrash } from '../../ui/icons'
import { Button, cx, EmptyState, IconButton, Notice, NumberInput, Screen, Segmented, Spinner, StickyFooter } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { FoodSearchSheet } from './FoodSearchSheet'
import { takePendingPhoto } from './pendingPhoto'

interface Row extends MatchedItem {
  key: number
  grams: number
}

export default function PhotoLog() {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const [params] = useSearchParams()
  const date = params.get('d') ?? today
  const [meal, setMeal] = useState<Meal>((params.get('meal') as Meal | null) ?? mealForNow())
  const file = useRef<HTMLInputElement>(null)
  const cfg = useLiveQuery(async () => (await aiConfig()) ?? null, [])
  const [photo, setPhoto] = useState<Blob | null>(null)
  const photoUrl = useObjectUrl(photo)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [rematch, setRematch] = useState<number | 'new' | null>(null)
  const back = `/food${date !== today ? `?d=${date}` : ''}`

  const analyze = async (f: File | undefined) => {
    if (!f || !cfg) return
    setPhoto(f)
    setError(null)
    setRows(null)
    setBusy(true)
    try {
      const { items, preview } = await analyzeMealPhoto(cfg, f)
      setPhoto(preview)
      const foods = [...(await db.foods.toArray()), ...(await recipeFoods())]
      setRows(matchItems(items, foods).map((m, i) => ({ ...m, key: i, grams: m.seen.grams })))
      if (!items.length) setError('In diesem Foto wurde kein Essen erkannt.')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  // The picked photo is waiting; without one (a reload, a link) there is nothing to show here.
  const started = useRef(false)
  useEffect(() => {
    if (!cfg || started.current) return
    started.current = true
    const f = takePendingPhoto()
    if (f) void analyze(f)
    else navigate(-1)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg])

  const update = (key: number, patch: Partial<Row>) => setRows((cur) => (cur ?? []).map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const ready = rows?.filter((r) => r.food && r.grams > 0) ?? []
  const unmatched = rows?.filter((r) => !r.food).length ?? 0
  const total = ready.reduce((n, r) => n + (r.food!.per100.kcal * r.grams) / 100, 0)

  const log = async () => {
    if (!ready.length || unmatched) return
    const entries: DiaryEntry[] = []
    for (const r of ready) entries.push(await logFood(r.food!, { grams: r.grams }, meal, date, 'photo'))
    const prev = (await getSetting('aiStats')) ?? { meals: 0, items: 0, aiGrams: 0, finalGrams: 0, absDiffGrams: 0 }
    const seen = ready.filter((r) => r.seen.grams > 0)
    await setSetting('aiStats', {
      meals: prev.meals + 1,
      items: prev.items + seen.length,
      aiGrams: prev.aiGrams + seen.reduce((n, r) => n + r.seen.grams, 0),
      finalGrams: prev.finalGrams + seen.reduce((n, r) => n + r.grams, 0),
      absDiffGrams: prev.absDiffGrams + seen.reduce((n, r) => n + Math.abs(r.grams - r.seen.grams), 0),
    })
    haptic('success')
    toast({ message: `${count(entries.length, 'Eintrag', 'Einträge')} · ${fmtInt(total)} kcal eingetragen`, action: { label: 'Rückgängig', onClick: () => void deleteEntries(entries.map((e) => e.id)) } })
    navigate(back, { replace: true })
  }

  const pick = (f: Food) => {
    if (rematch === 'new') setRows((cur) => [...(cur ?? []), { key: Date.now(), seen: { name: f.name, grams: 0, confidence: 1 }, food: f, alternatives: [], grams: f.lastPortionG ?? 100 }])
    else if (rematch != null) update(rematch, { food: f })
    setRematch(null)
  }

  if (cfg === undefined) return null
  if (cfg === null)
    return (
      <Screen back={back} title="Foto">
        <EmptyState icon={<IconCamera size={28} />} title="Für Fotos braucht es einen Schlüssel">
          Mit einem kostenlosen Schlüssel von Google Gemini erkennt die App dein Essen auf Fotos. Er bleibt auf diesem iPhone.
          <div className="mt-4">
            <Button onClick={() => navigate('/more/ai')}>Einrichten</Button>
          </div>
        </EmptyState>
      </Screen>
    )

  return (
    <Screen back={back} title="Foto" subtitle={date !== today ? relativeDay(date, today) : undefined} large={false} bottomPad={false} className="pb-[calc(env(safe-area-inset-bottom)+11rem)]">
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => void analyze(e.target.files?.[0]).finally(() => (e.target.value = ''))} />

      {!rows && photoUrl && (
        <div className="relative mt-2 overflow-hidden rounded-[30px] shadow-[var(--shadow-card)]">
          <img src={photoUrl} alt="Das Foto der Mahlzeit" className={cx('aspect-[4/5] w-full object-cover transition duration-500', busy && 'scale-105 brightness-75')} />
          {busy && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white" role="status">
              <span className="siri relative flex size-20 items-center justify-center rounded-full">
                <Spinner className="relative size-8 text-white" />
              </span>
              <p className="text-[17px] font-semibold">Erkenne dein Essen …</p>
            </div>
          )}
        </div>
      )}
      {error && (
        <Notice tone="danger" className="mt-3">
          {error}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => file.current?.click()}>
              Neues Foto
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate(`/food/add?meal=${meal}${date !== today ? `&d=${date}` : ''}`)}>
              Selbst suchen
            </Button>
          </div>
        </Notice>
      )}

      {rows && rows.length > 0 && (
        <>
          <div className="mt-3 flex items-center gap-3">
            {photoUrl && <img src={photoUrl} alt="Das Foto der Mahlzeit" className="size-20 shrink-0 rounded-[16px] object-cover" />}
            <div>
              <p className="text-[15px] font-semibold text-ink-2">Gesamt</p>
              <p className="text-[34px] font-bold leading-none tracking-tight tabular-nums">
                {fmtInt(total)} <span className="text-[15px] font-semibold text-ink-2">kcal</span>
              </p>
            </div>
          </div>
          <div className="card mt-3 divide-y divide-line overflow-hidden">
            {rows.map((r) => {
              const low = r.seen.confidence < LOW_CONFIDENCE
              return (
                <div key={r.key} className={cx('p-3', !r.food && 'bg-warn-soft')}>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{r.food ? r.food.name : 'Kein Treffer in deinen Lebensmitteln'}</p>
                      <p className="truncate text-[13px] text-ink-2">
                        Erkannt als „{r.seen.name}“{r.seen.grams ? `, etwa ${r.seen.grams} g` : ''}
                      </p>
                    </div>
                    {low && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-soft px-2 py-0.5 text-[13px] font-bold text-warn-ink">
                        <IconAlert size={12} /> prüfen
                      </span>
                    )}
                    <IconButton label={`${r.seen.name} entfernen`} className="-mr-1 -mt-1 size-9 text-ink-3" onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>
                      <IconTrash size={17} />
                    </IconButton>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button type="button" aria-label="10 g weniger" className="press flex size-10 items-center justify-center rounded-full bg-fill" onClick={() => update(r.key, { grams: Math.max(5, r.grams - 10) })}>
                      <IconMinus size={18} />
                    </button>
                    <NumberInput value={r.grams} ariaLabel={`${r.food?.name ?? r.seen.name}, Gramm`} onChange={(n) => update(r.key, { grams: n ?? 0 })} className="w-24" inputClassName="text-center !min-h-10" />
                    <button type="button" aria-label="10 g mehr" className="press flex size-10 items-center justify-center rounded-full bg-fill" onClick={() => update(r.key, { grams: r.grams + 10 })}>
                      <IconPlus size={18} />
                    </button>
                    <span className="ml-auto text-[15px] font-semibold tabular-nums">{r.food ? `${fmtInt((r.food.per100.kcal * r.grams) / 100)} kcal` : '–'}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.alternatives.slice(0, 3).map((alt) => (
                      <button key={alt.id} type="button" className="press rounded-full bg-fill px-3 py-1 text-[13px] font-semibold" onClick={() => update(r.key, { food: alt, alternatives: [r.food, ...r.alternatives.filter((a) => a.id !== alt.id)].filter((x): x is Food => !!x) })}>
                        {alt.name}
                      </button>
                    ))}
                    <button type="button" className="press rounded-full px-2 py-1 text-[13px] font-semibold text-brand-ink" onClick={() => setRematch(r.key)}>
                      {r.food ? 'Anderes …' : 'Lebensmittel wählen …'}
                    </button>
                  </div>
                </div>
              )
            })}
            <button type="button" className="press flex min-h-12 w-full items-center gap-2 px-4 text-[15px] font-semibold text-brand-ink" onClick={() => setRematch('new')}>
              <IconPlus size={18} strokeWidth={2.6} /> Eintrag hinzufügen
            </button>
          </div>
          {unmatched > 0 && (
            <Notice tone="warn" className="mt-3">
              {unmatched} {unmatched === 1 ? 'Eintrag hat' : 'Einträge haben'} keinen Treffer in deinen Lebensmitteln. Wähl eins aus oder entferne {unmatched === 1 ? 'ihn' : 'sie'}.
            </Notice>
          )}
          <Button block variant="ghost" className="mt-2" onClick={() => file.current?.click()}>
            Neues Foto
          </Button>
          <StickyFooter>
            <div className="flex w-full flex-col gap-2">
              <Segmented size="sm" value={meal} options={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} onChange={setMeal} />
              <Button block size="lg" disabled={!ready.length || unmatched > 0} onClick={() => void log()}>
                Eintragen · {fmtInt(total)} kcal
              </Button>
            </div>
          </StickyFooter>
        </>
      )}

      <FoodSearchSheet open={rematch != null} title={rematch === 'new' ? 'Eintrag hinzufügen' : 'Lebensmittel wählen'} onClose={() => setRematch(null)} onPick={pick} />
    </Screen>
  )
}
