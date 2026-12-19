// The questions on one scrolling screen, in four groups. Every answer can be changed later.

import type { ReactNode } from 'react'
import type { Joint } from '../../../db'
import {
  DAYS_OPTIONS,
  EQUIPMENT_CHOICES,
  excludedGroups,
  JOINT_LABEL,
  JOINTS,
  MINUTES_OPTIONS,
  REGION_LABEL,
  REGIONS,
  splitFor,
  type EquipmentChoice,
  type PlanAnswers,
  type PlanGoal,
  type Region,
} from '../../../lib/planner'
import { GROUP_LABEL, GROUPS, WEEKDAY_SHORT } from '../../../lib/volume'
import { IconCheck } from '../../../ui/icons'
import { Chip, cx, Segmented, Toggle } from '../../../ui/kit'

/** A titled group of questions on one card, rows split by hairlines. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-[15px] font-semibold text-ink-2">{title}</h2>
      <div className="card divide-y divide-line px-4">{children}</div>
    </section>
  )
}

/** One question inside a group: its label, an optional note on the right, the control. */
function Row({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="py-4">
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h3 className="text-[16px] font-semibold">{title}</h3>
        {aside && <span className="truncate text-[13px] font-semibold text-ink-3">{aside}</span>}
      </div>
      {children}
    </div>
  )
}

function Choices<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; hint: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" className="-mx-1 space-y-1">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx('press flex w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition-colors', on ? 'bg-fill' : 'active:bg-fill')}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold">{o.label}</span>
              <span className="block text-[15px] text-ink-2">{o.hint}</span>
            </span>
            <span className={cx('flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors', on ? 'btn-accent border-transparent' : 'border-line')}>
              {on && <IconCheck size={14} strokeWidth={3.2} className="animate-pop" />}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function PlanQuestions({ value, onChange }: { value: PlanAnswers; onChange: (v: PlanAnswers) => void }) {
  const set = <K extends keyof PlanAnswers>(k: K, v: PlanAnswers[K]) => onChange({ ...value, [k]: v })
  const toggleJoint = (j: Joint) => set('injuries', value.injuries.includes(j) ? value.injuries.filter((x) => x !== j) : [...value.injuries, j])
  const exclude = value.exclude ?? []
  const toggleRegion = (r: Region) => {
    const next = exclude.includes(r) ? exclude.filter((x) => x !== r) : [...exclude, r]
    const out = excludedGroups(next)
    // priorities in a left-out region make no sense any more
    onChange({ ...value, exclude: next, priority: value.priority.filter((g) => !out.has(g)), weekdays: undefined })
  }
  const split = splitFor(value)
  const out = excludedGroups(exclude)
  return (
    <div className="space-y-6">
      <Group title="Deine Woche">
        <Row title="Tage pro Woche" aside={`${split.label}: ${split.weekdays.map((d) => WEEKDAY_SHORT[d]).join(', ')}`}>
          <Segmented
            value={value.daysPerWeek}
            options={DAYS_OPTIONS.map((d) => ({ value: d as number, label: String(d) }))}
            onChange={(d) => onChange({ ...value, daysPerWeek: d, weekdays: undefined })}
          />
        </Row>
        <Row title="Minuten pro Einheit">
          <Segmented value={value.minutes} options={MINUTES_OPTIONS.map((m) => ({ value: m as number, label: String(m) }))} onChange={(m) => set('minutes', m)} />
        </Row>
      </Group>

      <Group title="Über dich">
        <Row title="Trainingserfahrung" aside="in Jahren">
          <Segmented
            value={value.experience}
            options={[
              { value: 'beginner', label: 'Unter 1' },
              { value: 'intermediate', label: '1–3' },
              { value: 'advanced', label: 'Über 3' },
            ]}
            onChange={(e) => set('experience', e)}
          />
        </Row>
        <Row title="Ziel">
          <Segmented
            value={value.goal}
            options={[
              { value: 'muscle' as PlanGoal, label: 'Aufbau' },
              { value: 'strength' as PlanGoal, label: 'Kraft' },
              { value: 'cut' as PlanGoal, label: 'Diät' },
            ]}
            onChange={(g) => set('goal', g)}
          />
        </Row>
      </Group>

      <Group title="Wo trainierst du?">
        <div className="py-2">
          <Choices<EquipmentChoice>
            value={value.equipment}
            options={(Object.keys(EQUIPMENT_CHOICES) as EquipmentChoice[]).map((k) => ({ value: k, label: EQUIPMENT_CHOICES[k].label, hint: EQUIPMENT_CHOICES[k].hint }))}
            onChange={(e) => set('equipment', e)}
          />
        </div>
      </Group>

      <Group title="Anpassen (optional)">
        <Row title="Auslassen">
          <div className="flex flex-wrap gap-2">
            <Chip active={exclude.length === 0} onClick={() => onChange({ ...value, exclude: [], weekdays: undefined })}>
              Nichts
            </Chip>
            {REGIONS.map((r) => {
              const on = exclude.includes(r)
              const last = !on && exclude.length >= REGIONS.length - 1
              return (
                <Chip key={r} active={on} className={last ? 'opacity-40' : undefined} onClick={() => !last && toggleRegion(r)}>
                  {REGION_LABEL[r]}
                </Chip>
              )
            })}
          </div>
        </Row>
        <Row title="Schmerzen oder Verletzungen">
          <div className="flex flex-wrap gap-2">
            <Chip active={value.injuries.length === 0} onClick={() => set('injuries', [])}>
              Keine
            </Chip>
            {JOINTS.map((j) => (
              <Chip key={j} active={value.injuries.includes(j)} onClick={() => toggleJoint(j)}>
                {JOINT_LABEL[j]}
              </Chip>
            ))}
          </div>
        </Row>
        <Row title="Schwerpunkte" aside="bis zu zwei">
          <div className="flex flex-wrap gap-2">
            {GROUPS.filter((g) => !out.has(g)).map((g) => {
              const on = value.priority.includes(g)
              const full = !on && value.priority.length >= 2
              return (
                <Chip
                  key={g}
                  active={on}
                  className={full ? 'opacity-40' : undefined}
                  onClick={() => {
                    if (on) set('priority', value.priority.filter((x) => x !== g))
                    else if (!full) set('priority', [...value.priority, g])
                  }}
                >
                  {GROUP_LABEL[g]}
                </Chip>
              )
            })}
          </div>
        </Row>
        <div className="-mx-4">
          <Toggle label="Supersätze erlauben" hint="Nur wenn die Zeit sonst nicht reicht" checked={!value.noSupersets} onChange={(v) => onChange({ ...value, noSupersets: v ? undefined : true })} />
        </div>
      </Group>
    </div>
  )
}
