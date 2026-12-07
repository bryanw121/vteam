/**
 * Reading a metrics graph by dragging a finger along it (#604), pure. The plot spans
 * [plotLeft, plotLeft + plotWidth]; a line chart's points sit on its ends and evenly between,
 * a bar chart's in the middle of equal slots. A finger past either edge reads the end point.
 */
import { formatDateTime } from './dateFormat'
import { EVENT_TIME_ZONE } from '../constants/time'

export type ChartKind = 'line' | 'bar'

export function nearestIndex(x: number, plotLeft: number, plotWidth: number, count: number, kind: ChartKind = 'line'): number | null {
  if (count <= 0 || !(plotWidth > 0)) return null
  if (count === 1) return 0
  const t = (x - plotLeft) / plotWidth
  const raw = kind === 'line' ? t * (count - 1) : t * count - 0.5
  return Math.min(count - 1, Math.max(0, Math.round(raw)))
}

export type ChartReadout = { value: string; when: string; latest: boolean }

/**
 * What the chart's header says: the picked point, or the latest one when nothing is picked.
 * A null value (an hour with no sample) reads "No data", never 0.
 */
export function readout(values: readonly (number | null)[], labels: readonly string[], index: number | null, format: (n: number) => string = n => n.toLocaleString('en-US')): ChartReadout | null {
  if (!values.length) return null
  const latest = index === null || index < 0 || index >= values.length
  const i = latest ? values.length - 1 : index
  const v = values[i]
  return { value: v === null || v === undefined ? 'No data' : format(v), when: labels[i] ?? '', latest }
}

/** "Sun, Dec 6 · 7 AM": a point's moment, weekday always, in the club's time zone. */
export function momentLabel(iso: string, withTime = true): string {
  const d = new Date(iso)
  const day = formatDateTime(d, { weekday: 'short', month: 'short', day: 'numeric', timeZone: EVENT_TIME_ZONE })
  if (!withTime) return day
  const time = formatDateTime(d, { hour: 'numeric', minute: '2-digit', timeZone: EVENT_TIME_ZONE }).replace(':00', '')
  return `${day} · ${time}`
}

/** Arrow keys move one point; Escape (null) goes back to the latest. */
export function keyStep(index: number | null, count: number, key: string): number | null | undefined {
  if (key === 'Escape') return null
  if (key !== 'ArrowLeft' && key !== 'ArrowRight' || count <= 0) return undefined
  const from = index ?? count - 1
  return Math.min(count - 1, Math.max(0, from + (key === 'ArrowLeft' ? -1 : 1)))
}
