// Meal photo to diary. First the photo with an optional description: what is written there
// ("veganes Faschiertes, 1 EL Olivenöl") beats what the photo seems to show. The photo then
// goes to the user's own model, which names the dish and its ingredients with estimated
// grams; each ingredient is matched to the local food list, whose values supply the macros.
// The result is one dish. What needs a look (assumed, unsure, not found) is shown at once,
// the rest is folded away. A sentence such as "das ist Tofu, kein Huhn" has it read again.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { aiConfig, analyzeMealPhoto, mealPicture } from '../../adapters/vision'
import { db, type Food, type Meal } from '../../db'
import { useObjectUrl, useSetting, useToday } from '../../hooks'
import { doubtOf, matchItems, type MatchedItem } from '../../lib/ai'
import { relativeDay } from '../../lib/dates'
import { dishTotals, partOf } from '../../lib/dish'
import { count, fmtInt } from '../../lib/format'
import { deleteEntries, logDish, mealForNow } from '../../store/diary'
import { saveFood } from '../../store/foods'
import { recipeFoods } from '../../store/recipes'
import { setSetting } from '../../store/settings'
import { IconCamera, IconChevronDown, IconPlus, IconSend, IconSparkle, IconStar, IconTrash } from '../../ui/icons'
import { Button, Card, cx, EmptyState, Field, inputCls, Notice, Screen, Spinner, StickyFooter, TextInput } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { FoodSearchSheet } from './FoodSearchSheet'
import { MealChoice } from './MealChoice'
import { PartChip, PartRow } from './PartRow'
import { takePendingPhoto } from './pendingPhoto'

interface Row extends MatchedItem {
  key: number
  grams: number
  /** Looked at by the user: no longer in doubt. */
  ok?: boolean
}

const doubt = (r: Row) => (r.ok && r.food ? null : doubtOf(r))

export default function PhotoLog() {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const [params] = useSearchParams()
  const date = params.get('d') ?? today
  const [meal, setMeal] = useState<Meal>((params.get('meal') as Meal | null) ?? mealForNow())
  const file = useRef<HTMLInputElement>(null)
  const cfg = useLiveQuery(async () => (await aiConfig()) ?? null, [])
  const stored = useSetting('photoNote') ?? ''
  /** The note for every photo while it is written: it counts for this photo already. */
  const [draft, setDraft] = useState<string | null>(null)
  const always = draft ?? stored
  const [photo, setPhoto] = useState<Blob | null>(null)
  const photoUrl = useObjectUrl(photo)
  const [note, setNote] = useState('')
  /** Everything written about this meal so far, the description first. */
  const [notes, setNotes] = useState<string[]>([])
  /** The last correction, worth keeping when it is true of every meal. */
  const [fix, setFix] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [unfolded, setUnfolded] = useState(false)
  const [rematch, setRematch] = useState<number | 'new' | null>(null)
  const back = `/food${date !== today ? `?d=${date}` : ''}`

  const take = async (f: File | undefined) => {
    if (!f) return
    setRows(null)
    setNotes([])
    setNote('')
    setError(null)
    try {
      setPhoto(await mealPicture(f))
    } catch {
      setPhoto(null)
      setError('Dieses Bild lässt sich nicht öffnen.')
    }
  }

  // The picked photo is waiting; without one (a reload, a link) there is nothing to show here.
  const started = useRef(false)
  useEffect(() => {
    if (!cfg || started.current) return
    started.current = true
    const f = takePendingPhoto()
    if (f) void take(f)
    else navigate(-1)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg])

  const keepAlways = async (text: string) => {
    await setSetting('photoNote', text.trim())
    setDraft(null)
  }

  const analyze = async () => {
    if (!photo || !cfg || busy) return
    const said = [...notes, note.trim()].filter(Boolean)
    if (draft != null) void keepAlways(draft)
    setError(null)
    setBusy(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    try {
      const foods = [...(await db.foods.toArray()), ...(await recipeFoods())]
      const before = rows?.map((r) => ({ name: r.food?.name ?? r.seen.name, grams: r.grams }))
      const seen = await analyzeMealPhoto(cfg, photo, { notes: said, always, before })
      if (!seen.items.length) {
        setError('In diesem Foto wurde kein Essen erkannt. Beschreib kurz, was es ist, oder nimm ein neues Foto.')
        return
      }
      setRows(matchItems(seen.items, foods).map((m, i) => ({ ...m, key: i, grams: m.seen.grams })))
      setName(seen.dish || seen.items[0].name)
      setNotes(said)
      setFix(rows ? note.trim() : '')
      setNote('')
      setUnfolded(seen.items.length < 3)
      haptic('success')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const update = (key: number, patch: Partial<Row>) => setRows((cur) => (cur ?? []).map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const drop = (key: number) => setRows((cur) => (cur ?? []).filter((r) => r.key !== key))
  const choose = (r: Row, food: Food) => update(r.key, { food, ok: true, alternatives: [r.food, ...r.alternatives.filter((a) => a.id !== food.id)].filter((x): x is Food => !!x) })

  /** A food the list does not have, with the model's values: saved as an own food, so it is there next time. */
  const takeEstimate = async (r: Row) => {
    if (!r.seen.per100) return
    choose(r, await saveFood({ name: r.seen.name, source: 'custom', per100: r.seen.per100 }))
  }

  const ready = rows?.filter((r) => r.food && r.grams > 0) ?? []
  const missing = rows?.filter((r) => !r.food).length ?? 0
  const doubtful = rows?.filter((r) => doubt(r)) ?? []
  const clear = rows?.filter((r) => !doubt(r)) ?? []
  const { macros } = dishTotals(ready.map((r) => partOf(r.food!, r.grams)))

  const logged = useRef(false)
  const log = async () => {
    if (!ready.length || missing || logged.current) return
    logged.current = true
    const entry = await logDish(name, ready.map((r) => ({ food: r.food!, grams: r.grams })), meal, date)
    haptic('success')
    toast({ message: `${entry.name} · ${fmtInt(entry.macros.kcal)} kcal eingetragen`, action: { label: 'Rückgängig', onClick: () => void deleteEntries([entry.id]) } })
    navigate(back, { replace: true })
  }

  const pick = (f: Food) => {
    const r = rows?.find((x) => x.key === rematch)
    if (r) choose(r, f)
    else {
      setRows((cur) => [...(cur ?? []), { key: Date.now(), seen: { name: f.name, grams: 0, confidence: 1 }, food: f, alternatives: [], grams: f.lastPortionG ?? f.servings[0]?.grams ?? 100, ok: true }])
      setUnfolded(true)
    }
    setRematch(null)
  }

  if (cfg === undefined) return null
  if (cfg === null)
    return (
      <Screen back={back} title="Foto">
        <EmptyState icon={<IconCamera size={28} />} title="Für Fotos braucht es einen Schlüssel">
          Mit einem kostenlosen Schlüssel von Google Gemini erkennt die App dein Essen auf Fotos. Er bleibt auf diesem Gerät.
          <div className="mt-4">
            <Button onClick={() => navigate('/more/ai')}>Einrichten</Button>
          </div>
        </EmptyState>
      </Screen>
    )

  const row = (r: Row) => {
    const d = doubt(r)
    return (
      <PartRow
        key={r.key}
        name={r.food?.name ?? r.seen.name}
        note={r.food && !r.ok && r.food.name !== r.seen.name ? `Erkannt als „${r.seen.name}“` : undefined}
        doubt={d ?? undefined}
        grams={r.grams}
        kcal={r.food ? (r.food.per100.kcal * r.grams) / 100 : null}
        onGrams={(grams) => update(r.key, { grams })}
      >
        {d && r.food && <PartChip onClick={() => update(r.key, { ok: true })}>Stimmt</PartChip>}
        {(!r.food || d === 'passt nur ungefähr') && r.seen.per100 && <PartChip onClick={() => void takeEstimate(r)}>Schätzwert nehmen: {fmtInt(r.seen.per100.kcal)} kcal/100 g</PartChip>}
        {!r.seen.guess &&
          r.alternatives.slice(0, 2).map((a) => (
            <PartChip key={a.id} onClick={() => choose(r, a)}>
              {a.name}
            </PartChip>
          ))}
        {!r.seen.guess && <PartChip onClick={() => setRematch(r.key)}>{r.food ? 'Anderes …' : 'Suchen …'}</PartChip>}
        {r.seen.guess ? (
          <PartChip onClick={() => drop(r.key)}>Nicht drin</PartChip>
        ) : (
          <PartChip label={`${r.food?.name ?? r.seen.name} entfernen`} onClick={() => drop(r.key)}>
            <IconTrash size={16} />
          </PartChip>
        )}
      </PartRow>
    )
  }

  return (
    <Screen back={back} title="Foto" subtitle={date !== today ? relativeDay(date, today) : undefined} large={false} bottomPad={false} className={rows ? 'pb-[calc(env(safe-area-inset-bottom)+11rem)]' : 'pb-8'}>
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => void take(e.target.files?.[0]).finally(() => (e.target.value = ''))} />

      {photoUrl && (!rows || busy) && (
        <div className="relative overflow-hidden rounded-card shadow-[var(--shadow-card)]">
          <img src={photoUrl} alt="Das Foto der Mahlzeit" className={cx('aspect-[4/3] w-full object-cover transition duration-500', busy && 'scale-105 brightness-75')} />
          {busy && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white" role="status">
              <span className="siri relative flex size-20 items-center justify-center rounded-full">
                <Spinner className="relative size-8 text-white" />
              </span>
              <p className="text-headline">{rows ? 'Schaue noch einmal hin …' : 'Erkenne dein Essen …'}</p>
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

      {photo && !rows && !busy && (
        <div className="mt-4 space-y-4">
          <Field label="Beschreibung (optional)" hint="Was du schreibst, zählt mehr als das Foto. Am meisten helfen Mengen.">
            <textarea rows={2} value={note} placeholder="z. B. veganes Faschiertes, 1 EL Olivenöl, 200 g Reis" onChange={(e) => setNote(e.target.value)} className={cx(inputCls, 'resize-none py-3 leading-snug')} />
          </Field>
          <Button block size="lg" onClick={() => void analyze()}>
            <IconSparkle size={20} /> Analysieren
          </Button>
          {draft != null ? (
            <div className="animate-in">
              <Field label="Gilt für jedes Foto">
                <textarea
                  rows={2}
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="z. B. Faschiertes ist bei mir immer vegan"
                  onBlur={() => void keepAlways(draft)}
                  className={cx(inputCls, 'resize-none py-3 leading-snug')}
                />
              </Field>
            </div>
          ) : (
            <button type="button" className="press flex min-h-12 w-full items-center gap-3 rounded-2xl px-1 text-left" onClick={() => setDraft(stored)}>
              <IconStar size={20} className="shrink-0 text-ink-2" />
              <span className="min-w-0 flex-1">
                <span className="block text-subhead font-semibold">{always ? 'Gilt für jedes Foto' : 'Hinweis für jedes Foto festlegen'}</span>
                <span className="line-clamp-2 text-subhead text-ink-2">{always || 'z. B. „Faschiertes ist bei mir immer vegan“'}</span>
              </span>
            </button>
          )}
        </div>
      )}

      {rows && !busy && (
        <>
          <Card className="mt-1 !p-0 overflow-hidden">
            <div className="flex items-center gap-3.5 p-4">
              {photoUrl && <img src={photoUrl} alt="Das Foto der Mahlzeit" className="size-20 shrink-0 rounded-2xl object-cover" />}
              <div className="min-w-0 flex-1">
                <h2 className="line-clamp-2 text-headline leading-tight">{name}</h2>
                <p className="mt-1.5 text-title leading-none tabular-nums">
                  {fmtInt(macros.kcal)} <span className="text-subhead font-semibold text-ink-2">kcal</span>
                </p>
                <p className="mt-1 text-subhead tabular-nums text-ink-2">
                  E {fmtInt(macros.protein)} · K {fmtInt(macros.carbs)} · F {fmtInt(macros.fat)} g
                </p>
              </div>
            </div>
            {doubtful.length > 0 && (
              <div className="divide-y divide-line border-t border-line">
                <p className="px-4 pb-1 pt-3 text-subhead font-semibold text-ink-2">{count(doubtful.length, 'Zutat', 'Zutaten')} prüfen</p>
                {doubtful.map(row)}
              </div>
            )}
            {clear.length > 0 && (
              <button type="button" aria-expanded={unfolded} className="press flex min-h-13 w-full items-center gap-2 border-t border-line px-4 py-3 text-left" onClick={() => (haptic(), setUnfolded(!unfolded))}>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold">{count(clear.length, doubtful.length ? 'weitere Zutat' : 'Zutat', doubtful.length ? 'weitere Zutaten' : 'Zutaten')}</span>
                  {!unfolded && <span className="line-clamp-2 text-subhead text-ink-2">{clear.map((r) => `${r.food!.name} ${fmtInt(r.grams)} g`).join(', ')}</span>}
                </span>
                <IconChevronDown size={20} className={cx('shrink-0 text-ink-2 transition-transform duration-300', unfolded && 'rotate-180')} />
              </button>
            )}
            {unfolded && <div className="animate-in divide-y divide-line border-t border-line">{clear.map(row)}</div>}
            <button type="button" className="press flex min-h-12 w-full items-center gap-2 border-t border-line px-4 text-subhead font-semibold" onClick={() => setRematch('new')}>
              <IconPlus size={18} /> Zutat hinzufügen
            </button>
          </Card>
          {missing > 0 && (
            <Notice tone="warn" className="mt-3">
              {count(missing, 'Zutat steht', 'Zutaten stehen')} nicht in deinen Lebensmitteln. Nimm den Schätzwert, such etwas Passendes oder entferne {missing === 1 ? 'sie' : 'sie alle'}.
            </Notice>
          )}

          <form
            className="mt-5"
            onSubmit={(e) => {
              e.preventDefault()
              if (note.trim()) void analyze()
            }}
          >
            <Field label="Stimmt etwas nicht?">
              <div className="flex gap-2">
                <TextInput value={note} enterKeyHint="send" placeholder="z. B. das ist Tofu, kein Huhn" onChange={(e) => setNote(e.target.value)} className="min-w-0 flex-1" />
                <Button type="submit" variant="secondary" aria-label="Neu auswerten" disabled={!note.trim()} className="!size-[52px] shrink-0 !p-0">
                  <IconSend size={20} />
                </Button>
              </div>
            </Field>
            {notes.length > 0 && <p className="mt-2 px-1 text-subhead text-ink-2">Berücksichtigt: {notes.join(' · ')}</p>}
            {fix && !always.includes(fix) && (
              <button
                type="button"
                className="press mt-1 flex min-h-11 w-full items-center gap-2 px-1 text-left text-subhead font-semibold"
                onClick={() => {
                  haptic('success')
                  void setSetting('photoNote', [always, fix].filter(Boolean).join('. '))
                  toast({ message: 'Gilt ab jetzt für jedes Foto', action: { label: 'Rückgängig', onClick: () => void setSetting('photoNote', always) } })
                }}
              >
                <IconStar size={18} className="shrink-0 text-ink-2" />
                <span className="min-w-0 flex-1 truncate">Für jedes Foto merken: „{fix}“</span>
              </button>
            )}
          </form>

          <Button block variant="ghost" className="mt-2" onClick={() => file.current?.click()}>
            Neues Foto
          </Button>
          <StickyFooter>
            <div className="flex w-full flex-col gap-2">
              <MealChoice value={meal} onChange={setMeal} />
              <Button block size="lg" disabled={!ready.length || missing > 0} onClick={() => void log()}>
                Eintragen · {fmtInt(macros.kcal)} kcal
              </Button>
            </div>
          </StickyFooter>
        </>
      )}

      <FoodSearchSheet open={rematch != null} title={rematch === 'new' ? 'Zutat hinzufügen' : 'Lebensmittel wählen'} onClose={() => setRematch(null)} onPick={pick} />
    </Screen>
  )
}
