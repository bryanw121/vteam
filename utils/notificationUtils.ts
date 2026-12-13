import { cityDate, cityDateKey, cityDateTime } from './cityTime'
import type { InboxBucket, InboxSection, NotificationItem } from '../types'

function parse(iso: string): Date {
  return new Date(/[Z+]/.test(iso) ? iso : iso + 'Z')
}

export function formatShortTime(iso: string): string {
  try {
    const d = parse(iso)
    if (isNaN(d.getTime())) return ''
    return cityDateTime(d, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

/** Calendar days from `key` to `todayKey` ("2026-12-11" → "2026-12-12" is 1); zone-free. */
function daysBetween(key: string, todayKey: string): number {
  const toUtc = (k: string) => {
    const [y, m, d] = k.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((toUtc(todayKey) - toUtc(key)) / 86_400_000)
}

/** Which inbox section a notification sits in (#692), by the city's calendar day, never the phone's. */
export function inboxBucket(iso: string, now: Date | number = Date.now()): InboxBucket {
  const d = parse(iso)
  if (isNaN(d.getTime())) return 'earlier'
  const days = daysBetween(cityDateKey(d), cityDateKey(now))
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return 'week'
  return 'earlier'
}

export const INBOX_BUCKET_TITLES: Record<InboxBucket, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  week: 'Earlier this week',
  earlier: 'Earlier',
}

/**
 * The time on the right of an inbox row (#692): "now", "5m", "3h" today; "Fri" this week;
 * "Sat, Nov 29" before that. Days are the city's.
 */
export function inboxTimeLabel(iso: string, now: Date | number = Date.now()): string {
  const d = parse(iso)
  if (isNaN(d.getTime())) return ''
  const bucket = inboxBucket(iso, now)
  if (bucket === 'today') {
    const mins = Math.max(0, Math.floor((Number(now) - d.getTime()) / 60_000))
    if (mins < 1) return 'now'
    if (mins < 60) return `${mins}m`
    return `${Math.floor(mins / 60)}h`
  }
  if (bucket === 'earlier') return cityDate(d)
  return cityDate(d, { weekday: 'short' })
}

/** When a row last changed: grouped rows (cheers, chat) bump `last_activity_at`; the inbox is ordered by it. */
export function inboxActivityAt(item: Pick<NotificationItem, 'created_at'> & { last_activity_at?: string | null }): string {
  return item.last_activity_at ?? item.created_at
}

const BUCKET_ORDER: InboxBucket[] = ['today', 'yesterday', 'week', 'earlier']

/**
 * The inbox split into day sections (#692), newest first, from every loaded page at once so a
 * page boundary inside a day never repeats that day's header. `coarse` (the bell dropdown) keeps
 * only Today and Earlier. Empty sections are left out.
 */
export function inboxSections(items: NotificationItem[], now: Date | number = Date.now(), coarse = false): InboxSection[] {
  const byKey = new Map<InboxBucket, InboxSection>()
  // Newest activity first even if rows arrive out of order (a realtime insert, a stale page).
  const sorted = [...items].sort((a, b) => parse(inboxActivityAt(b)).getTime() - parse(inboxActivityAt(a)).getTime())
  for (const item of sorted) {
    let key = inboxBucket(inboxActivityAt(item), now)
    if (coarse && key !== 'today') key = 'earlier'
    let section = byKey.get(key)
    if (!section) {
      section = { key, title: INBOX_BUCKET_TITLES[key], unread: 0, data: [] }
      byKey.set(key, section)
    }
    section.data.push(item)
    if (!item.read_at) section.unread += 1
  }
  return BUCKET_ORDER.flatMap(k => byKey.get(k) ?? [])
}

/** The header text: "Today · 3 new" when Today has unread rows, otherwise just the day. */
export function inboxSectionLabel(section: InboxSection): string {
  return section.key === 'today' && section.unread > 0 ? `${section.title} · ${section.unread} new` : section.title
}
