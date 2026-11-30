// "Kochen": what can I make with what is at home? A craving, the meal and a time limit
// go to the model with the pantry and the kitchen profile; ideas come back as cards to
// swipe – right to cook, left to skip (skipped dishes are not suggested again).

import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { aiConfig } from '../../../adapters/vision'
import type { Meal } from '../../../db'
import { useDayLeft, useNow, useSetting, useToday } from '../../../hooks'
import { count, fmtInt } from '../../../lib/format'
import { personalMinutes, type CheckedRecipe, type KitchenProfile } from '../../../lib/kitchen'
import { finishCooking, recipeIdeas, rejectRecipe } from '../../../store/cooking'
import { MEALS, mealForNow } from '../../../store/diary'
import { pantryItems } from '../../../store/pantry'
import { SETTING_DEFAULTS, setSetting } from '../../../store/settings'
import { IconCalendar, IconCheck, IconChevronRight, IconPot, IconSparkle, IconTimer, IconX } from '../../../ui/icons'
import { Button, Card, cx, Notice, Screen, Segmented, Sheet, Spinner, TextInput } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { useToast } from '../../../ui/toast'
import { FoodTabs } from '../FoodTabs'
import { KitchenProfileForm } from './KitchenProfileForm'
import { RecipeSheet } from './RecipeSheet'

const TONES = ['grad-violet', 'grad-coral', 'grad-blue', 'grad-green'] as const

function IdeaCard({ c, tone, minutes }: { c: CheckedRecipe; tone: string; minutes: number }) {
  return (
    <div className={cx('grad-card flex h-full flex-col p-5', tone)}>
      <p className="text-[15px] font-semibold text-white/85">{[c.recipe.cuisine, `${minutes} min`].filter(Boolean).join(' · ')}</p>
      <p className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.02em]">{c.recipe.name}</p>
      {c.recipe.note && <p className="mt-2 line-clamp-3 text-[17px] text-white/90">{c.recipe.note}</p>}
      <div className="mt-auto grid grid-cols-3 gap-3 pt-4">
        {[
          [fmtInt(c.macros.kcal), 'kcal'],
          [`${fmtInt(c.macros.protein)} g`, 'Eiweiß'],
          [`${Math.round(c.fromPantry * 100)} %`, 'im Vorrat'],
        ].map(([v, k]) => (
          <div key={k} className="min-w-0">
            <p className="text-[22px] font-bold tabular-nums">{v}</p>
            <p className="truncate text-[15px] text-white/85">{k}</p>
          </div>
        ))}
      </div>
      {c.missing.length > 0 && <p className="mt-3 truncate text-[15px] text-white/90">Fehlt: {c.missing.map((m) => m.name).join(', ')}</p>}
    </div>
  )
}

/** The top card follows the finger; past a third of the width it is decided. */
function Deck({ ideas, index, ratios, onDecide }: { ideas: CheckedRecipe[]; index: number; ratios: number[]; onDecide: (like: boolean) => void }) {
  const [dx, setDx] = useState(0)
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0)
  const [dragging, setDragging] = useState(false)
  const start = useRef<number | null>(null)
  const top = ideas[index]
  const next = ideas[index + 1]
  const decide = (like: boolean) => {
    haptic(like ? 'success' : undefined)
    setLeaving(like ? 1 : -1)
    window.setTimeout(() => {
      setLeaving(0)
      setDx(0)
      onDecide(like)
    }, 220)
  }
  const down = (e: ReactPointerEvent) => {
    start.current = e.clientX
    setDragging(true)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const move = (e: ReactPointerEvent) => {
    if (start.current != null) setDx(e.clientX - start.current)
  }
  const up = (e: ReactPointerEvent) => {
    if (start.current == null) return
    const d = e.clientX - start.current
    start.current = null
    setDragging(false)
    const limit = (e.currentTarget as HTMLElement).offsetWidth / 3
    if (Math.abs(d) > limit) decide(d > 0)
    else setDx(0)
  }
  if (!top) return null
  const x = leaving ? leaving * 600 : dx
  return (
    <div>
      <div className="relative h-[340px]">
        {next && (
          <div className="absolute inset-0 scale-[0.95] opacity-70" aria-hidden>
            <IdeaCard c={next} tone={TONES[(index + 1) % TONES.length]} minutes={personalMinutes(next.recipe, ratios)} />
          </div>
        )}
        <div
          className="absolute inset-0 touch-pan-y select-none"
          style={{ transform: `translateX(${x}px) rotate(${x / 22}deg)`, transition: dragging ? 'none' : 'transform 240ms var(--ease-spring)' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <IdeaCard c={top} tone={TONES[index % TONES.length]} minutes={personalMinutes(top.recipe, ratios)} />
          <span className="pointer-events-none absolute left-5 top-5 rounded-xl border-2 border-white px-3 py-1 text-[17px] font-bold uppercase text-white" style={{ opacity: Math.max(0, Math.min(1, x / 120)) }}>
            Kochen
          </span>
          <span className="pointer-events-none absolute right-5 top-5 rounded-xl border-2 border-white px-3 py-1 text-[17px] font-bold uppercase text-white" style={{ opacity: Math.max(0, Math.min(1, -x / 120)) }}>
            Nein
          </span>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-center gap-6">
        <button type="button" aria-label="Nein, nächste Idee" onClick={() => decide(false)} className="press flex size-16 items-center justify-center rounded-full bg-surface text-ink-2 shadow-float">
          <IconX size={28} strokeWidth={2.4} />
        </button>
        <span className="text-[15px] tabular-nums text-ink-2">
          {index + 1} / {ideas.length}
        </span>
        <button type="button" aria-label="Das koche ich" onClick={() => decide(true)} className="press btn-primary flex size-16 items-center justify-center rounded-full shadow-float">
          <IconCheck size={30} strokeWidth={2.6} />
        </button>
      </div>
    </div>
  )
}

const MEAL_SHORT: Record<Meal, string> = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend', snacks: 'Snack' }

const TIMES = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 0, label: 'Egal' },
]

export default function Cook() {
  const navigate = useNavigate()
  const toast = useToast()
  const today = useToday()
  const cfg = useLiveQuery(async () => (await aiConfig()) ?? null, [])
  const pantryCount = useLiveQuery(async () => (await pantryItems()).filter((i) => i.remaining >= 1).length, [])
  const profile = useSetting('kitchenProfile') ?? SETTING_DEFAULTS.kitchenProfile
  const ratios = useSetting('cookRatios') ?? []
  const cooking = useSetting('cooking')
  const plan = useSetting('weekPlan')
  const now = useNow(30_000)
  const left = useDayLeft(today)
  const [meal, setMeal] = useState<Meal>(mealForNow())
  const [craving, setCraving] = useState('')
  const [maxMinutes, setMaxMinutes] = useState(30)
  const [ideas, setIdeas] = useState<CheckedRecipe[] | null>(null)
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<CheckedRecipe | null>(null)
  const [setup, setSetup] = useState(false)
  const [draft, setDraft] = useState<KitchenProfile | null>(null)

  const suggest = async () => {
    if (!cfg) return
    if (!profile.set) {
      setSetup(true)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await recipeIdeas(cfg, { meal, craving, maxMinutes: maxMinutes || null, kcalLeft: left.kcal, proteinLeft: left.protein })
      setIdeas(res)
      setIndex(0)
      haptic('success')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const decide = (like: boolean) => {
    const c = ideas?.[index]
    if (!c) return
    if (like) setOpen(c)
    else void rejectRecipe(c.recipe.name)
    setIndex((i) => i + 1)
  }

  const finished = ideas && index >= ideas.length
  const cookingMin = cooking ? Math.max(0, Math.round((now - new Date(cooking.startedAt).getTime()) / 60_000)) : 0

  return (
    <Screen title="Essen" eyebrow="Kochen">
      <FoodTabs current="cook" />

      {cooking && (
        <Card className="mt-4">
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
              <IconTimer size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] font-semibold">{cooking.name}</p>
              <p className="text-[15px] text-ink-2">
                Läuft seit {cookingMin} min · Rezept: {cooking.minutes} min
              </p>
            </div>
            <Button
              size="sm"
              onClick={async () => {
                const m = await finishCooking()
                haptic('success')
                toast({ message: m ? `Fertig nach ${m} min – die App lernt dein Tempo.` : 'Timer beendet' })
              }}
            >
              Fertig
            </Button>
          </div>
        </Card>
      )}

      {!profile.set && (
        <button type="button" onClick={() => setSetup(true)} className="press card mt-4 flex w-full items-center gap-3 p-4 text-left">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-fill">
            <IconSparkle size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold">Einmal kurz einrichten</span>
            <span className="block text-[15px] text-ink-2">Ernährung, Allergien und Küchengeräte – 30 Sekunden.</span>
          </span>
          <IconChevronRight size={18} className="text-ink-3" />
        </button>
      )}

      {cfg === null && (
        <Notice tone="warn" className="mt-4">
          Rezeptideen brauchen einen KI-Zugang.{' '}
          <button type="button" className="font-semibold underline" onClick={() => navigate('/more/ai')}>
            KI einrichten
          </button>
        </Notice>
      )}
      {pantryCount === 0 && (
        <Notice className="mt-4">
          Dein Vorrat ist leer. Fotografiere zuerst einen Kassenbon,{' '}
          <button type="button" className="font-semibold underline" onClick={() => navigate('/food/pantry')}>
            zum Vorrat
          </button>
          .
        </Notice>
      )}

      {(!ideas || finished) && (
        <Card className="mt-4 space-y-4">
          <div className="flex items-center gap-2 text-[17px] font-semibold">
            <IconPot size={22} /> Was kochen wir?
          </div>
          <TextInput placeholder="Worauf hast du Lust? z. B. Indisch" aria-label="Worauf hast du Lust?" value={craving} onChange={(e) => setCraving(e.target.value)} enterKeyHint="go" />
          <Segmented size="sm" value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m, label: MEAL_SHORT[m] }))} />
          <Segmented size="sm" value={maxMinutes} onChange={setMaxMinutes} options={TIMES} />
          <Button block size="lg" disabled={!cfg || busy || !pantryCount} onClick={() => void suggest()}>
            {busy ? (
              <>
                <Spinner className="size-5" /> Denke nach …
              </>
            ) : finished ? (
              'Neue Ideen'
            ) : (
              'Rezepte vorschlagen'
            )}
          </Button>
          {finished && <p className="text-center text-[15px] text-ink-2">Keine weitere Idee – abgelehnte Gerichte kommen nicht wieder.</p>}
        </Card>
      )}
      {error && (
        <Notice tone="danger" className="mt-4">
          {error}
        </Notice>
      )}

      {ideas && !finished && (
        <div className="mt-4">
          <Deck ideas={ideas} index={index} ratios={ratios} onDecide={decide} />
          <p className="mt-3 text-center text-[15px] text-ink-2">Nach rechts wischen zum Kochen, nach links für die nächste Idee.</p>
        </div>
      )}

      <button type="button" onClick={() => navigate('/food/plan')} className="press card mt-6 flex w-full items-center gap-3 p-4 text-left">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-fill">
          <IconCalendar size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold">Wochenplan</span>
          <span className="block text-[15px] text-ink-2">
            {plan ? `${count(plan.days.reduce((n, d) => n + d.meals.length, 0), 'Gericht', 'Gerichte')} geplant` : 'Gerichte für mehrere Tage, Fehlendes auf die Einkaufsliste'}
          </span>
        </span>
        <IconChevronRight size={18} className="text-ink-3" />
      </button>

      <RecipeSheet recipe={open} meal={meal} left={left} onClose={() => setOpen(null)} />

      <Sheet
        open={setup}
        onClose={() => setSetup(false)}
        title="Deine Küche"
        footer={
          <Button
            block
            size="lg"
            onClick={() => {
              void setSetting('kitchenProfile', { ...(draft ?? profile), set: true })
              setSetup(false)
            }}
          >
            Fertig
          </Button>
        }
      >
        <KitchenProfileForm
          value={draft ?? profile}
          onChange={(p) => {
            setDraft(p)
            void setSetting('kitchenProfile', p)
          }}
        />
      </Sheet>
    </Screen>
  )
}
