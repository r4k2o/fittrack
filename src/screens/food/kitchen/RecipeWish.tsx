// "Etwas mit Lachs, 15 Minuten": a wish becomes a recipe through the user's own AI provider.
// It is only looked at here; what sounds good goes to the editor and from there into the
// catalogue, where it stays.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { aiConfig, AiError, askText } from '../../../adapters/vision'
import { db } from '../../../db'
import { useSetting } from '../../../hooks'
import { matchItems, type MatchedItem } from '../../../lib/ai'
import { fmtInt } from '../../../lib/format'
import { portionsText } from '../../../lib/menu'
import { ideaPrompt, parseIdea, type RecipeIdea } from '../../../lib/recipeIdea'
import { recipeTotals } from '../../../lib/recipes'
import { allDishes } from '../../../store/recipes'
import { setSetting } from '../../../store/settings'
import { IconSparkle } from '../../../ui/icons'
import { Button, Chip, Field, Group, Notice, Sheet, Spinner, TextInput } from '../../../ui/kit'
import { haptic } from '../../../ui/motion'
import { setPendingRecipe } from '../pendingRecipe'

const EXAMPLES = ['Schnell und viel Eiweiß', 'Für 4 Tage vorkochen', 'Aus dem Airfryer', 'Mit veganem Faschiertem', 'Etwas Asiatisches']

interface Result {
  idea: RecipeIdea
  items: MatchedItem[]
}

export function RecipeWish({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="KI-Rezeptidee">
      {open && <WishForm />}
    </Sheet>
  )
}

function WishForm() {
  const navigate = useNavigate()
  const cfg = useLiveQuery(async () => (await aiConfig()) ?? null, [])
  const savedNote = useSetting('kitchenNote')
  const [note, setNote] = useState<string | null>(null)
  const [wish, setWish] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [refused, setRefused] = useState<string[]>([])
  useEffect(() => {
    if (savedNote !== undefined) setNote((n) => n ?? savedNote)
  }, [savedNote])

  if (cfg === undefined || note === null)
    return (
      <div className="flex justify-center py-10 text-ink-2">
        <Spinner />
      </div>
    )
  if (!cfg)
    return (
      <div className="space-y-4 pb-1">
        <Notice>Dafür brauchst du einen Schlüssel für eine KI, wie bei der Fotoerkennung. Den richtest du einmal ein.</Notice>
        <Button block size="lg" onClick={() => navigate('/more/ai')}>
          KI einrichten
        </Button>
      </div>
    )

  const ask = async (again = false) => {
    setBusy(true)
    setError(null)
    try {
      if (note !== savedNote) await setSetting('kitchenNote', note)
      const no = again && result ? [...refused, result.idea.name] : refused
      setRefused(no)
      const own = (await allDishes()).filter((r) => r.lastUsedAt).map((r) => r.name)
      const answer = await askText(cfg, ideaPrompt({ wish, note, avoid: [...no, ...own].slice(0, 40) }), true)
      let idea: RecipeIdea
      try {
        idea = parseIdea(answer)
      } catch {
        throw new AiError('Die Antwort hatte nicht die erwartete Form. Bitte nochmal versuchen.')
      }
      setResult({ idea, items: matchItems(idea.items, await db.foods.toArray()) })
      haptic('success')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const take = () => {
    if (!result) return
    const { idea, items } = result
    setPendingRecipe({
      draft: {
        name: idea.name,
        servings: idea.servings,
        cookedWeightG: null,
        ingredients: items.flatMap((i) => (i.food ? [{ foodId: i.food.id, grams: i.seen.grams }] : [])),
        minutes: idea.minutes,
        keepDays: idea.keepDays,
        meals: idea.meals,
        spice: idea.spice,
        steps: idea.steps,
      },
      open: items.filter((i) => !i.food).map((i) => ({ name: i.seen.name, grams: i.seen.grams })),
    })
    navigate('/food/recipe/new')
  }

  if (result) {
    const { idea, items } = result
    const foods = new Map(items.flatMap((i) => (i.food ? [[i.food.id, i.food] as const] : [])))
    const per = recipeTotals({ servings: idea.servings, cookedWeightG: null, ingredients: items.flatMap((i) => (i.food ? [{ foodId: i.food.id, grams: i.seen.grams }] : [])) }, foods).perServing
    const missing = items.filter((i) => !i.food).length
    return (
      <div className="space-y-4 pb-1">
        <div>
          <p className="text-title2">{idea.name}</p>
          <p className="mt-1 text-subhead text-ink-2">
            {[idea.minutes ? `${idea.minutes} Min` : '', portionsText(idea.servings), `${missing ? 'mind. ' : ''}${fmtInt(per.kcal)} kcal`, `${fmtInt(per.protein)} g Eiweiß je Portion`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <Group className="!bg-fill !shadow-none">
          {items.map((i, n) => (
            <div key={n} className="flex min-h-11 items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1">
                {i.food?.name ?? i.seen.name}
                {!i.food && <span className="block text-footnote text-warn-ink">Kein passendes Lebensmittel gefunden</span>}
              </span>
              <span className="shrink-0 tabular-nums text-ink-2">{fmtInt(i.seen.grams)} g</span>
            </div>
          ))}
        </Group>
        {idea.steps.length > 0 && <p className="px-1 text-subhead text-ink-2">{idea.steps.join(' ')}</p>}
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" variant="secondary" disabled={busy} onClick={() => void ask(true)}>
            {busy ? <Spinner className="size-5" /> : 'Andere Idee'}
          </Button>
          <Button size="lg" disabled={busy} onClick={take}>
            Übernehmen
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form
      className="space-y-4 pb-1"
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy) void ask()
      }}
    >
      <Field label="Worauf hast du Lust?">
        <TextInput value={wish} placeholder="z. B. Nudeln mit Tofu, 15 Minuten" onChange={(e) => setWish(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((x) => (
          <Chip key={x} active={wish === x} onClick={() => setWish(wish === x ? '' : x)}>
            {x}
          </Chip>
        ))}
      </div>
      <Field label="Deine Küche">
        <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="w-full resize-none rounded-2xl bg-fill px-4 py-3 text-base outline-none" />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button block size="lg" type="submit" disabled={busy}>
        {busy ? <Spinner className="size-5" /> : <IconSparkle size={20} />} Rezept vorschlagen
      </Button>
      <p className="px-1 text-footnote text-ink-2">Dein Wunsch und der Text zur Küche gehen an deinen KI-Anbieter. Die Nährwerte rechnet die App selbst.</p>
    </form>
  )
}
