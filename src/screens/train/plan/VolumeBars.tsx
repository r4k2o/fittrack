// Weekly sets per muscle group: one bar per group on a shared scale, the plan's target as
// a tick. Only a group below the minimum that still grows a muscle is pointed out.

import { GROUP_LABEL, GROUPS, VOLUME_MINIMUM, type Volume } from '../../../lib/volume'
import { IconAlert } from '../../../ui/icons'

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','))

export function VolumeBars({ volume, targets, caption }: { volume: Volume; targets?: Volume; caption?: string }) {
  // groups the plan leaves out on purpose (target 0, e.g. "no legs") are not shown
  const shown = GROUPS.filter((g) => !targets || targets[g] > 0 || volume[g] > 0)
  const top = Math.max(14, ...shown.map((g) => Math.max(volume[g], targets?.[g] ?? 0)))
  const pct = (v: number) => `${(Math.max(v, 0) / top) * 100}%`
  return (
    <figure className="m-0">
      <figcaption className="text-subhead font-semibold text-ink-2">{caption ?? 'Sätze pro Muskel und Woche'}</figcaption>
      <ul className="mt-3 space-y-2.5">
        {shown.map((g) => {
          const v = volume[g]
          const t = targets?.[g]
          // Without targets (a plan by hand) a muscle left out altogether was the user's choice.
          const low = v < VOLUME_MINIMUM && (targets ? (t ?? 0) >= VOLUME_MINIMUM * 1.5 : v > 0)
          return (
            <li key={g} className="flex items-center gap-2" aria-label={`${GROUP_LABEL[g]}: ${fmt(v)} Sätze${t ? `, Ziel ${t}` : ''}${low ? ', wenig' : ''}`}>
              <span className="w-[6rem] shrink-0 truncate text-subhead">{GROUP_LABEL[g]}</span>
              <span className="relative h-3 flex-1 rounded-full bg-fill" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded-full bg-train transition-[width] duration-500 ease-[var(--ease-out)]" style={{ width: pct(v) }} />
                {!!t && <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: pct(t) }} />}
              </span>
              <span className="flex w-10 shrink-0 items-center justify-end gap-0.5 text-subhead font-semibold tabular-nums">
                {low && <IconAlert size={13} className="text-warn-ink" />}
                {fmt(v)}
              </span>
            </li>
          )
        })}
      </ul>
      {targets && (
        <p className="mt-3 flex items-center gap-1.5 text-footnote text-ink-2" aria-hidden>
          <span className="h-3 w-0.5 rounded-full bg-ink" /> Ziel
        </p>
      )}
    </figure>
  )
}
