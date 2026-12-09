import { cityDate, cityDateKey, cityTime, nextDateKey } from './cityTime'

/**
 * Chat times, once per group (Dec 8 2026): a time under every message was clunky, so a room shows
 * a centred time above a message only when it starts a new stretch of conversation: the first
 * message loaded, a new day in the city, or a gap of TIME_GAP_MS since the message before.
 * Tapping a message still shows its own time (MessageBubble).
 */
export const TIME_GAP_MS = 15 * 60_000

type Stamped = { id: string; created_at: string }

/** Message id → the time line drawn above it. `messages` is newest first, as the room holds them. */
export function timeHeaders(messages: readonly Stamped[], now: Date | number = Date.now()): Map<string, string> {
  const out = new Map<string, string>()
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    const older = messages[i + 1]
    const t = Date.parse(m.created_at)
    if (older) {
      const prev = Date.parse(older.created_at)
      if (t - prev < TIME_GAP_MS && cityDateKey(t) === cityDateKey(prev)) continue
    }
    out.set(m.id, chatTimeLabel(t, now))
  }
  return out
}

/** "Today 4:32 PM", "Yesterday 9:10 AM", "Sat 7:10 PM" this week, "Sat, Dec 6 · 7:10 PM", a year on older ones. */
export function chatTimeLabel(instant: Date | number, now: Date | number = Date.now()): string {
  const day = cityDateKey(instant)
  const today = cityDateKey(now)
  const time = cityTime(instant)
  if (day === today) return `Today ${time}`
  if (nextDateKey(day) === today) return `Yesterday ${time}`
  if (day > nextDateKey(today, -7)) return `${cityDate(instant, { weekday: 'short' })} ${time}`
  const sameYear = day.slice(0, 4) === today.slice(0, 4)
  const date = cityDate(instant, sameYear
    ? { weekday: 'short', month: 'short', day: 'numeric' }
    : { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
  return `${date} · ${time}`
}

/**
 * Ids of the messages that end a run (Messenger puts the sender's picture beside these): the newest
 * message, or one followed by someone else's message or by a new time line. `messages` is newest first.
 */
export function lastOfRuns(messages: readonly (Stamped & { sender_id: string })[], headers: ReadonlyMap<string, string>): Set<string> {
  const out = new Set<string>()
  for (let i = 0; i < messages.length; i++) {
    const newer = messages[i - 1]
    if (!newer || newer.sender_id !== messages[i].sender_id || headers.has(newer.id)) out.add(messages[i].id)
  }
  return out
}
