// Chart building blocks for the Progress page: a time-series chart (Chart.js) with a
// hairline crosshair, on a white card or on a coloured one, and its legend. Values and
// labels stay in text colours; every chart states its unit in its card.

import { CategoryScale, Chart, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip, type Plugin } from 'chart.js'
import { useMemo } from 'react'
import { Line } from 'react-chartjs-2'
import { useColorScheme } from '../../ui/theme'
import { addDays, daysBetween, formatDayMonth, formatDayShort } from '../../lib/dates'
import type { DayValue } from '../../lib/trends'
import { cx } from '../../ui/kit'
import { css, withAlpha } from './chartUtils'

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler)

export interface Series {
  label: string
  /** A CSS custom property such as "--body", read at draw time so both themes work. */
  colorVar: string
  points: readonly DayValue[]
  mode: 'line' | 'area' | 'points'
  endDot?: boolean
  /** A small dot on every point of the line. */
  dots?: boolean
}

interface Props {
  series: Series[]
  from: string
  to: string
  format: (n: number) => string
  /** Shorter values for the axis, where the unit would only repeat. */
  axisFormat?: (n: number) => string
  height?: number
  /** Drawn in white, for the coloured cards. */
  onColor?: boolean
  label: string
}

/** Axis ends on round numbers close to the data, with at most five lines. */
function niceRange(values: number[]): { min: number; max: number; stepSize: number } | null {
  if (!values.length) return null
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const stepSize = [0.5, 1, 2, 5, 10, 20, 50].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) <= 4) ?? 100
  const min = Math.floor(lo / stepSize) * stepSize
  return { min, max: Math.max(min + stepSize, Math.ceil(hi / stepSize) * stepSize), stepSize }
}

export function TimeChart({ series, from, to, format, axisFormat = format, height = 220, onColor = false, label }: Props) {
  const scheme = useColorScheme()
  const span = Math.max(1, daysBetween(from, to))
  const x = (d: string) => daysBetween(from, d)

  const data = useMemo(() => {
    const surface = onColor ? 'transparent' : css('--surface')
    return {
      datasets: series.map((s, i) => {
        const color = onColor ? (s.mode === 'points' ? 'rgba(255,255,255,0.45)' : '#ffffff') : css(s.colorVar) || css('--ink-3')
        const pts = s.points.filter((p) => p.date >= from && p.date <= to).map((p) => ({ x: x(p.date), y: Math.round(p.value * 100) / 100 }))
        const n = pts.length
        if (s.mode === 'points')
          return {
            label: s.label,
            data: pts,
            showLine: false,
            pointRadius: onColor || n > 120 ? 2.5 : 4,
            pointHoverRadius: 5,
            pointBackgroundColor: color,
            pointBorderColor: surface,
            pointBorderWidth: onColor ? 0 : 2,
            order: 2 + i,
          }
        return {
          label: s.label,
          data: pts,
          borderColor: color,
          borderWidth: onColor ? 3 : 2,
          borderCapStyle: 'round' as const,
          borderJoinStyle: 'round' as const,
          backgroundColor: withAlpha(color, onColor ? 0.14 : 0.1),
          fill: s.mode === 'area' ? ('start' as const) : false,
          tension: 0.35,
          pointRadius: pts.map((_, j) => (s.endDot && j === n - 1 ? (onColor ? 5 : 4) : s.dots ? 3.5 : 0)),
          pointHoverRadius: 5,
          pointBackgroundColor: color,
          pointBorderColor: surface,
          pointBorderWidth: 2,
          order: 1 + i,
        }
      }),
    }
  }, [series, from, to, scheme, onColor]) // eslint-disable-line

  const plugin = useMemo<Plugin<'line'>>(
    () => ({
      id: 'crosshair',
      afterDatasetsDraw(chart) {
        const px = chart.tooltip?.getActiveElements()[0]?.element.x
        if (px == null) return
        const { top, bottom } = chart.chartArea
        const ctx = chart.ctx
        ctx.save()
        ctx.strokeStyle = onColor ? 'rgba(255,255,255,0.6)' : css('--ink-3')
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(px, top)
        ctx.lineTo(px, bottom)
        ctx.stroke()
        ctx.restore()
      },
    }),
    [onColor],
  )

  const range = useMemo(() => niceRange(series.flatMap((s) => s.points.filter((p) => p.date >= from && p.date <= to).map((p) => p.value))), [series, from, to])

  const options = useMemo(() => {
    const text = onColor ? 'rgba(255,255,255,0.85)' : css('--ink-2')
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 350 },
      interaction: { mode: 'nearest' as const, axis: 'x' as const, intersect: false },
      layout: { padding: { top: 6, right: 6 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: css('--ink'),
          titleColor: css('--page'),
          bodyColor: css('--page'),
          padding: 10,
          cornerRadius: 12,
          displayColors: false,
          callbacks: {
            title: (items: { parsed: { x: number | null } }[]) => formatDayShort(addDays(from, items[0]?.parsed.x ?? 0)),
            label: (item: { dataset: { label?: string }; parsed: { y: number | null } }) => `${item.dataset.label}: ${format(item.parsed.y ?? 0)}`,
          },
        },
      },
      scales: {
        x: {
          type: 'linear' as const,
          min: 0,
          max: span,
          grid: { display: false },
          border: { color: onColor ? 'rgba(255,255,255,0.3)' : css('--line') },
          ticks: { color: text, maxRotation: 0, maxTicksLimit: 4, font: { size: 12 }, callback: (v: number | string) => formatDayMonth(addDays(from, Number(v))) },
        },
        y: {
          ...(range && { min: range.min, max: range.max }),
          grid: { color: onColor ? 'rgba(255,255,255,0.18)' : css('--line'), lineWidth: 1 },
          border: { display: false },
          ticks: { color: text, ...(range && { stepSize: range.stepSize }), font: { size: 12 }, callback: (v: number | string) => axisFormat(Number(v)) },
        },
      },
    }
  }, [from, span, format, axisFormat, range, onColor, scheme]) // eslint-disable-line

  return (
    <div style={{ height }} role="img" aria-label={label}>
      <Line data={data} options={options} plugins={[plugin]} />
    </div>
  )
}

export interface LegendItem {
  label: string
  /** Any CSS colour. */
  color: string
  kind: 'line' | 'dot' | 'bar' | 'dash'
}

export function Legend({ items, className }: { items: LegendItem[]; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-1 text-footnote', className)} aria-hidden>
      {items.map((it) => (
        <span key={it.label} className="flex items-center gap-1.5">
          {it.kind === 'dot' && <span className="size-2 rounded-full" style={{ background: it.color }} />}
          {it.kind === 'line' && <span className="h-[3px] w-4 rounded-full" style={{ background: it.color }} />}
          {it.kind === 'bar' && <span className="h-2.5 w-3 rounded-[3px]" style={{ background: it.color }} />}
          {it.kind === 'dash' && <span className="w-4 border-t-[1.5px] border-dashed" style={{ borderColor: it.color }} />}
          {it.label}
        </span>
      ))}
    </div>
  )
}
