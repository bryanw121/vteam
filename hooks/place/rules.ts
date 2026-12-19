import { cityDateKey, cityParts, cityTime } from '../../utils/cityTime'
import type { ExternalSession, UsualSession } from '../../types'

/** A place's usual week (#724): plain functions, no React or Supabase (layers, docs/agents/layout.md). */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const norm = (s: string) => s.trim().toLowerCase()

/**
 * What repeats: the same title from the same source on the same weekday and time, on two dates or
 * more, Monday first. One slot listed by two sources (a gym's own page and Reclub) shows once, the
 * one with a price. Nothing when fewer than two sessions repeat: the list below says it already.
 */
export function usualWeek(sessions: readonly ExternalSession[], timeZone: string): UsualSession[] {
  const series = new Map<string, { s: ExternalSession; dates: Set<string>; weekday: number; minutes: number }>()
  for (const s of sessions) {
    const at = new Date(s.starts_at)
    const p = cityParts(at, timeZone)
    const minutes = p.hour * 60 + p.minute
    const key = [p.weekday, minutes, s.source_id, norm(s.title)].join('|')
    const have = series.get(key) ?? { s, dates: new Set<string>(), weekday: p.weekday, minutes }
    have.dates.add(cityDateKey(at, timeZone))
    series.set(key, have)
  }
  const repeats = [...series.values()].filter(x => x.dates.size >= 2)
  const kept = repeats.filter(x => !repeats.some(y =>
    y !== x && y.weekday === x.weekday && y.minutes === x.minutes && y.s.source_id !== x.s.source_id
    && (Number(!!y.s.price) - Number(!!x.s.price) || x.s.source_id.localeCompare(y.s.source_id)) > 0))
  if (kept.length < 2) return []
  return kept
    .sort((a, b) => (a.weekday + 6) % 7 - (b.weekday + 6) % 7 || a.minutes - b.minutes || a.s.title.localeCompare(b.s.title))
    .map(x => ({ key: x.s.id, day: DAYS[x.weekday], title: x.s.title.trim(), time: cityTime(new Date(x.s.starts_at), undefined, timeZone), price: x.s.price }))
}
