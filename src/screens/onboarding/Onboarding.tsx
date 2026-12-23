// Onboarding in about a minute: a welcome, one question per page with a sensible answer
// already chosen, and at the end what it was for: the calorie target and the first
// workout. It asks only what those two need; details have their place under Account, and
// camera or microphone are asked for when they are first used. Nothing is saved before the
// last tap. Opened from Account it is a preview that saves nothing at all.

import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Experience, GoalType, Sex } from '../../db'
import { isIos, isStandalone } from '../../hooks'
import { DISCLAIMER } from '../../lib/copy'
import { addDays, localDay, relativeDay, weekStart } from '../../lib/dates'
import { fmt1, fmtInt } from '../../lib/format'
import { activityFor, calculateTargets, EVERYDAY } from '../../lib/nutrition'
import { EQUIPMENT_CHOICES, EXPERIENCE_OPTIONS, generatePlan, MINUTES_OPTIONS, type EquipmentChoice } from '../../lib/planner'
import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../../lib/volume'
import { applyRestore, readBackup } from '../../store/backup'
import { adoptPlan, libraryExercises } from '../../store/plans'
import { buildInputs, completeOnboarding, saveProfileAndTargets, type AboutYou } from '../../store/profile'
import { IconChevronLeft, IconFood, IconTrain, IconTrendDown, IconTrendFlat, IconTrendUp, IconX } from '../../ui/icons'
import { AnimatedNumber, Button, CardTitle, CheckMark, cx, IconButton, Notice, Sheet, Spinner, StickyFooter } from '../../ui/kit'
import { haptic } from '../../ui/motion'
import { useToast } from '../../ui/toast'
import { Wheel, WheelFrame } from '../../ui/Wheel'
import { ExerciseIcon } from '../shared/ExerciseIcon'
import { Figure } from '../shared/ExerciseMotion'
import { InstallCard } from './InstallCard'

const PAGES = ['goal', 'sex', 'year', 'height', 'weight', 'everyday', 'days', 'place', 'time', 'experience', 'result'] as const
type Page = (typeof PAGES)[number]
/** The questions about training; without them there is no plan yet, and the rest works. */
const TRAINING: readonly Page[] = ['days', 'place', 'time', 'experience']

const GOAL_OPTIONS: { value: GoalType; label: string; detail: string; icon: typeof IconTrendUp }[] = [
  { value: 'bulk', label: 'Muskeln aufbauen', detail: 'Langsam zunehmen, möglichst wenig Fett', icon: IconTrendUp },
  { value: 'cut', label: 'Abnehmen', detail: 'Fett verlieren und Muskeln behalten', icon: IconTrendDown },
  { value: 'maintain', label: 'Gewicht halten', detail: 'Fit bleiben und stärker werden', icon: IconTrendFlat },
]
const PLACES: EquipmentChoice[] = ['full', 'machines', 'barbell', 'dumbbell', 'bodyweight']

/** Where the wheels start; the first turn replaces it. */
const TYPICAL: Record<Sex, { heightCm: number; weightKg: number }> = { male: { heightCm: 180, weightKg: 80 }, female: { heightCm: 167, weightKg: 65 } }

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
const HEIGHTS = range(130, 220)
const KILOS = range(35, 220)
const TENTHS = range(0, 9)

function Question({ title, why, children }: { title: string; why?: string; children: ReactNode }) {
  return (
    <section className="animate-rise pt-3">
      <h1 className="text-title">{title}</h1>
      {why && <p className="mt-1.5 text-base text-ink-2">{why}</p>}
      <div className="mt-7">{children}</div>
    </section>
  )
}

function Options<T extends string | number>({ label, value, options, onChange }: { label: string; value: T | null; options: readonly { value: T; label: string; detail?: string; icon?: typeof IconTrendUp }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="space-y-2.5">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => {
              haptic()
              onChange(o.value)
            }}
            className={cx('card press flex min-h-[68px] w-full items-center gap-4 px-5 py-3.5 text-left transition-shadow', on && 'ring-2 ring-ink')}
          >
            {o.icon && <o.icon size={24} className="shrink-0" />}
            <span className="min-w-0 flex-1">
              <span className="block text-headline">{o.label}</span>
              {o.detail && <span className="block text-subhead text-ink-2">{o.detail}</span>}
            </span>
            <CheckMark on={on} />
          </button>
        )
      })}
    </div>
  )
}

function Welcome({ preview, onStart }: { preview: boolean; onStart: () => void }) {
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState(false)
  const [busy, setBusy] = useState(false)

  /** A new phone or a freshly added icon: everything comes back from the file, without questions. */
  const restore = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    try {
      const r = await readBackup(f)
      if (!r.ok) return toast({ message: r.errors[0] })
      await applyRestore(r.content, 'replace')
    } catch (e) {
      toast({ message: `Das Backup ließ sich nicht laden: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grad-card grad-violet !fixed inset-0 z-10 flex flex-col !rounded-none px-6 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-[env(safe-area-inset-top)]">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
        <span aria-hidden className="welcome-dot size-28 rounded-full bg-white" />
        <h1 style={{ fontFamily: "'Unbounded', var(--font-sans)" }} className="mt-12 text-title uppercase leading-none">
          Balance
        </h1>
        <p className="mt-4 max-w-xs text-base text-white/90">Consistency is not based on your willpower, it is based on your system. This app gives you exactly that system.</p>
      </div>
      <div className="mx-auto w-full max-w-xl text-center">
        <button type="button" disabled={busy} onClick={onStart} className="btn-on-color press min-h-[52px] w-full rounded-full text-headline">
          Los geht's
        </button>
        <button type="button" disabled={busy} onClick={() => (preview ? toast({ message: 'In der Vorschau wird nichts geladen.' }) : file.current?.click())} className="press mt-1 min-h-11 rounded-full px-4 text-subhead font-semibold">
          {busy ? 'Backup wird geladen …' : 'Ich habe ein Backup'}
        </button>
        <input ref={file} type="file" accept=".zip,application/zip" className="hidden" onChange={(e) => void restore(e.target.files?.[0])} />
        <p className="mx-auto mt-1 max-w-sm text-footnote text-white/80">
          Mit dem Start bestätigst du, dass du mindestens 18 bist und den{' '}
          <button type="button" onClick={() => setNotice(true)} className="font-semibold text-white underline underline-offset-2">
            Gesundheitshinweis
          </button>{' '}
          gelesen hast.
        </p>
      </div>
      <Sheet open={notice} onClose={() => setNotice(false)} title="Gesundheitshinweis">
        <p className="pb-2 text-left text-base text-ink-2">{DISCLAIMER}</p>
      </Sheet>
    </div>
  )
}

export default function Onboarding() {
  const navigate = useNavigate()
  const preview = useSearchParams()[0].has('preview')
  const library = useLiveQuery(() => libraryExercises(), [])
  const today = localDay()
  const thisYear = Number(today.slice(0, 4))

  const [step, setStep] = useState(-1)
  /** The exercise of the first workout that is seen in motion. */
  const [shown, setShown] = useState<string | null>(null)
  const [goal, setGoal] = useState<GoalType>('bulk')
  const [sex, setSex] = useState<Sex | null>(null)
  const [year, setYear] = useState(thisYear - 30)
  const [height, setHeight] = useState<number | null>(null)
  const [weight, setWeight] = useState<number | null>(null)
  const [everyday, setEveryday] = useState(0)
  const [withPlan, setWithPlan] = useState(true)
  const [weekdays, setWeekdays] = useState([0, 2, 4])
  const [place, setPlace] = useState<EquipmentChoice>('full')
  const [minutes, setMinutes] = useState(60)
  const [experience, setExperience] = useState<Experience>('beginner')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const typical = TYPICAL[sex ?? 'male']
  // Only the year is asked: a few months change the calories by two or three a day.
  const about: AboutYou = { sex: sex ?? 'male', birthDate: `${year}-07-01`, heightCm: height ?? typical.heightCm, weightKg: weight ?? typical.weightKg, bodyFatPct: null }
  const activity = activityFor(everyday, withPlan ? weekdays.length : 0)
  const usual = buildInputs(about, activity, goal)
  // Someone who sits all day gets a gentler diet, so nobody starts below the resting need.
  const inputs = goal === 'cut' && calculateTargets(usual).kcal < calculateTargets(usual).restingKcal ? { ...usual, goalAdjustPct: -15 } : usual
  const targets = calculateTargets(inputs)

  const page = PAGES[step]
  const plan = useMemo(
    () =>
      page === 'result' && withPlan && library?.length
        ? generatePlan({ daysPerWeek: weekdays.length, weekdays, minutes, experience, equipment: place, injuries: [], goal: goal === 'cut' ? 'cut' : 'muscle', priority: [] }, library)
        : null,
    [page, withPlan, library, weekdays, minutes, experience, place, goal],
  )

  if (isIos() && !isStandalone() && !preview) return <InstallCard />

  const go = (n: number) => {
    haptic()
    setStep(n)
    window.scrollTo(0, 0)
  }
  const back = () => go(page === 'result' && !withPlan ? PAGES.indexOf('days') : step - 1)
  const close = () => navigate('/more', { replace: true })

  if (step < 0)
    return (
      <>
        <Welcome preview={preview} onStart={() => go(0)} />
        {preview && (
          <IconButton label="Vorschau schließen" onClick={close} className="glass-on-color !fixed right-4 top-[calc(env(safe-area-inset-top)+0.75rem)] z-20 !text-white">
            <IconX />
          </IconButton>
        )}
      </>
    )

  const finish = async () => {
    if (preview) return close()
    setSaving(true)
    setError(null)
    try {
      await saveProfileAndTargets(about, inputs)
      if (plan) await adoptPlan(plan)
      haptic('success')
      // the app shell leaves the welcome flow once this is stored
      await completeOnboarding(new Date().toISOString())
    } catch (e) {
      setSaving(false)
      setError(`Das Speichern hat nicht geklappt: ${(e as Error).message}`)
    }
  }

  const monday = weekStart(today)
  const first = plan?.days
    .map((d) => {
      const day = addDays(monday, d.weekday)
      return { day: day < today ? addDays(day, 7) : day, plan: d }
    })
    .sort((a, b) => a.day.localeCompare(b.day))[0]
  const byId = new Map(library?.map((e) => [e.id, e]))
  const firstFive = (first?.plan.exercises ?? []).slice(0, 5).flatMap((x) => byId.get(x.exerciseId) ?? [])
  const moving = firstFive.find((e) => e.id === shown) ?? firstFive[0]
  const kgPerWeek = ((targets.kcal - targets.maintenanceKcal) * 7) / 7700

  return (
    <div className="relative mx-auto min-h-dvh max-w-xl px-4 pb-32 pt-[env(safe-area-inset-top)]">
      <div className="flex min-h-14 items-center gap-2">
        <IconButton label="Zurück" onClick={back}>
          <IconChevronLeft />
        </IconButton>
        <div role="progressbar" aria-label="Fortschritt" aria-valuemin={1} aria-valuemax={PAGES.length} aria-valuenow={step + 1} className="h-1.5 flex-1 overflow-hidden rounded-full bg-fill-strong">
          <div className="h-full rounded-full bg-ink transition-[width] duration-500 ease-[var(--ease-out)]" style={{ width: `${((step + 1) / PAGES.length) * 100}%` }} />
        </div>
        {preview ? (
          <IconButton label="Vorschau schließen" onClick={close}>
            <IconX />
          </IconButton>
        ) : (
          <span className="size-11" />
        )}
      </div>

      {page === 'goal' && (
        <Question title="Was ist dein Ziel?">
          <Options label="Ziel" value={goal} options={GOAL_OPTIONS} onChange={setGoal} />
        </Question>
      )}

      {page === 'sex' && (
        <Question title="Dein Geschlecht?" why="Davon hängt ab, wie viel Energie dein Körper braucht.">
          <Options
            label="Geschlecht"
            value={sex}
            options={[
              { value: 'male' as Sex, label: 'Männlich' },
              { value: 'female' as Sex, label: 'Weiblich' },
            ]}
            onChange={(v) => {
              setSex(v)
              setStep(step + 1)
            }}
          />
        </Question>
      )}

      {page === 'year' && (
        <Question title="In welchem Jahr bist du geboren?">
          <WheelFrame>
            <Wheel label="Geburtsjahr" values={range(thisYear - 90, thisYear - 18)} value={year} onChange={setYear} className="w-40" />
          </WheelFrame>
        </Question>
      )}

      {page === 'height' && (
        <Question title="Wie groß bist du?">
          <WheelFrame unit="cm">
            <Wheel label="Größe in Zentimetern" values={HEIGHTS} value={about.heightCm} onChange={setHeight} className="w-28" />
          </WheelFrame>
        </Question>
      )}

      {page === 'weight' && (
        <Question title="Wie viel wiegst du?" why="Ungefähr reicht. Du kannst dich später wiegen.">
          <WheelFrame unit="kg">
            <Wheel label="Kilogramm" values={KILOS} value={Math.floor(about.weightKg)} onChange={(kg) => setWeight(kg + (Math.round(about.weightKg * 10) % 10) / 10)} className="w-20" />
            <span className="text-title">,</span>
            <Wheel label="Zehntel" values={TENTHS} value={Math.round(about.weightKg * 10) % 10} onChange={(n) => setWeight(Math.floor(about.weightKg) + n / 10)} className="w-14" />
          </WheelFrame>
        </Question>
      )}

      {page === 'everyday' && (
        <Question title="Wie sieht dein Alltag aus?" why="Ohne Training, das kommt extra dazu.">
          <Options label="Alltag" value={everyday} options={EVERYDAY} onChange={setEveryday} />
        </Question>
      )}

      {page === 'days' && (
        <Question title="Wann willst du trainieren?" why="Am besten mit einem Tag Pause dazwischen.">
          <div className="card px-4 py-6">
            <div role="group" aria-label="Trainingstage" className="flex justify-between gap-1">
              {WEEKDAY_SHORT.map((label, d) => {
                const on = weekdays.includes(d)
                return (
                  <button
                    key={label}
                    type="button"
                    aria-label={WEEKDAY_LONG[d]}
                    aria-pressed={on}
                    onClick={() => {
                      const next = on ? weekdays.filter((x) => x !== d) : [...weekdays, d].sort((a, b) => a - b)
                      if (next.length < 2 || next.length > 6) return
                      haptic()
                      setWeekdays(next)
                    }}
                    className={cx('press flex aspect-square w-full max-w-12 items-center justify-center rounded-full text-subhead font-semibold transition-colors', on ? 'text-white [background:var(--violet-base)]' : 'bg-fill text-ink-2')}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            <p aria-live="polite" className="mt-5 text-center text-headline">
              {weekdays.length} Tage pro Woche
            </p>
          </div>
        </Question>
      )}

      {page === 'place' && (
        <Question title="Wo trainierst du?">
          <Options label="Ort" value={place} options={PLACES.map((k) => ({ value: k, label: EQUIPMENT_CHOICES[k].label, detail: EQUIPMENT_CHOICES[k].hint }))} onChange={setPlace} />
        </Question>
      )}

      {page === 'time' && (
        <Question title="Wie viel Zeit hast du pro Training?">
          <Options label="Zeit" value={minutes} options={MINUTES_OPTIONS.map((m) => ({ value: m as number, label: `${m} Minuten` }))} onChange={setMinutes} />
        </Question>
      )}

      {page === 'experience' && (
        <Question title="Wie lange trainierst du schon?">
          <Options label="Erfahrung" value={experience} options={EXPERIENCE_OPTIONS} onChange={setExperience} />
        </Question>
      )}

      {page === 'result' && (
        <Question title="Alles bereit." why="Das passt sich an, sobald du trainierst und dich wiegst.">
          <div className="space-y-4">
            <div className="grad-card grad-coral p-5">
              <CardTitle onColor icon={<IconFood size={18} />}>
                Dein Kalorienziel
              </CardTitle>
              <p className="mt-2 flex items-baseline gap-2">
                <AnimatedNumber value={targets.kcal} className="text-hero" />
                <span className="text-headline">kcal pro Tag</span>
              </p>
              <p className="mt-1 text-base text-white/90">
                {Math.abs(kgPerWeek) < 0.05 ? 'Damit bleibt dein Gewicht gleich.' : `Damit ${kgPerWeek > 0 ? 'nimmst du etwa' : 'verlierst du etwa'} ${fmt1(Math.abs(kgPerWeek))} kg pro Woche${kgPerWeek > 0 ? ' zu' : ''}.`}
              </p>
              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  ['Eiweiß', targets.proteinG],
                  ['Kohlenh.', targets.carbsG],
                  ['Fett', targets.fatG],
                ].map(([name, g]) => (
                  <div key={name}>
                    <p className="text-subhead text-white/90">{name}</p>
                    <p className="text-title3">{fmtInt(g as number)} g</p>
                  </div>
                ))}
              </div>
            </div>
            {targets.warnings
              .filter((w) => w.code === 'minorNoDeficit' || w.code === 'belowResting')
              .map((w) => (
                <Notice key={w.code} tone="warn">
                  {w.message}
                </Notice>
              ))}

            {withPlan && !first && (
              <div className="grad-card grad-violet flex h-40 items-center justify-center">
                <Spinner />
              </div>
            )}
            {first && (
              <div className="grad-card grad-violet animate-rise p-5" style={{ '--i': 2 } as CSSProperties}>
                <CardTitle onColor icon={<IconTrain size={18} />}>
                  Dein erstes Training
                </CardTitle>
                <p className="mt-2 text-title1">{first.plan.name}</p>
                <p className="mt-0.5 text-base text-white/90">
                  {first.day <= addDays(today, 1) ? relativeDay(first.day, today) : WEEKDAY_LONG[first.plan.weekday]} · {first.plan.minutes} Min · {first.plan.exercises.length} Übungen
                </p>
                {moving && (
                  <>
                    <Figure ex={moving} className="mt-3 h-52" />
                    {/* room for two lines, so the pictures below stay where they are */}
                    <p className="mt-1 flex min-h-12 items-center justify-center text-balance text-center text-headline">{moving.name}</p>
                  </>
                )}
                <div className="mt-4 grid grid-cols-5 gap-2 max-[359px]:grid-cols-4 max-[359px]:[&>:nth-child(5)]:hidden">
                  {firstFive.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      aria-label={`${ex.name}: Ausführung ansehen`}
                      aria-pressed={ex === moving}
                      onClick={() => {
                        haptic()
                        setShown(ex.id)
                      }}
                      className={cx('press mx-auto rounded-2xl transition-shadow', ex === moving && 'shadow-[0_0_0_2.5px_#fff]')}
                    >
                      <ExerciseIcon ex={ex} size={52} onColor />
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-center text-subhead text-white/90">Tipp auf ein Bild, um die Ausführung zu sehen. Das geht auch später im Training.</p>
              </div>
            )}
            {error && <Notice tone="danger">{error}</Notice>}
          </div>
        </Question>
      )}

      <StickyFooter>
        {TRAINING.includes(page) && (
          <Button
            size="lg"
            variant="secondary"
            onClick={() => {
              setWithPlan(false)
              go(PAGES.indexOf('result'))
            }}
          >
            Überspringen
          </Button>
        )}
        <Button
          size="lg"
          className="flex-1"
          disabled={saving || (page === 'sex' && !sex) || (page === 'result' && withPlan && !plan)}
          onClick={() => {
            if (page === 'result') return void finish()
            if (TRAINING.includes(page)) setWithPlan(true)
            go(step + 1)
          }}
        >
          {saving ? <Spinner /> : page === 'result' ? 'App starten' : 'Weiter'}
        </Button>
      </StickyFooter>
    </div>
  )
}
