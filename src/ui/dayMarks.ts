// What a day is coloured for in the week strip and in the month calendar.

import type { CalendarMark } from '../store/plans'

/** What happened on a day; it fills the day in the colour of its topic. */
export type DayMark = CalendarMark | 'logged'

export const MARK_FILL: Record<DayMark, string> = {
  planned: 'text-white [background:var(--violet-base)]',
  done: 'btn-accent',
  missed: 'bg-[color-mix(in_srgb,var(--train)_16%,transparent)]',
  logged: 'bg-[color-mix(in_srgb,var(--food)_16%,transparent)]',
}

export const MARK_TEXT: Record<DayMark, string> = { planned: 'Training geplant', done: 'trainiert', missed: 'Training verpasst', logged: 'Essen eingetragen' }

/** A full colour, which the day's number sits on in white or black. */
export const isSolid = (mark: DayMark | undefined) => mark === 'planned' || mark === 'done'
