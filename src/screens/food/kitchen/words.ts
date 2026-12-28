// The few words that go under a dish wherever it is listed.

import type { Recipe } from '../../../db'
import { formatDayMonth } from '../../../lib/dates'
import { untilText } from '../../../lib/menu'
import { WEEKDAY_LONG } from '../../../lib/volume'
import { weekdayOf } from '../../../lib/weekplan'

/** The facts under a dish, those there are: "35 Min · 677 kcal · 35 g Eiweiß". */
export const dishLine = (r: Recipe, ...more: string[]): string => [r.minutes ? `${r.minutes} Min` : '', ...more].filter(Boolean).join(' · ')

/** "gut bis Donnerstag". */
export const goodUntil = (until: string, today: string): string => untilText(until, today, (d) => WEEKDAY_LONG[weekdayOf(d)], formatDayMonth)
