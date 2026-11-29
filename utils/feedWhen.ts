import { EVENT_TIME_ZONE } from '../constants/time'
import { formatDateParts } from './dateFormat'
import { parseEventDate } from './index'
import type { EventWithDetails, FeedWhen } from '../types'

const WEEKEND_DAYS = new Set(['Sat', 'Sun'])

/**
 * Matches `game_alert_matches()` in Postgres (#419): in `EVENT_TIME_ZONE`
 * (America/Chicago), Saturday and Sunday are `weekend`, Mon–Fri at 5:00 PM or
 * later are `weekday_evening`, and Mon–Fri before 5:00 PM are `weekday_day`.
 */
export function matchesWhen(startsAt: string, when: FeedWhen): boolean {
  if (when === 'any') return true
  const date = parseEventDate(startsAt)
  if (Number.isNaN(date.getTime())) return true
  const parts = formatDateParts(date, {
    timeZone: EVENT_TIME_ZONE,
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  })
  const weekday = parts.find(p => p.type === 'weekday')?.value ?? ''
  const hour = Number(parts.find(p => p.type === 'hour')?.value ?? '0') % 24
  const isWeekend = WEEKEND_DAYS.has(weekday)
  if (when === 'weekend') return isWeekend
  if (isWeekend) return false
  return when === 'weekday_evening' ? hour >= 17 : hour < 17
}

/**
 * Multi-day outside tournaments span `[startsOn, endsOn]` (`YYYY-MM-DD`):
 * they fit `when` if any day in the range fits (weekends match Sat/Sun;
 * weekdays match Mon–Fri).
 */
export function matchesProgramWhen(startsOn: string | null | undefined, endsOn: string | null | undefined, when: FeedWhen): boolean {
  if (when === 'any' || !startsOn) return true
  const start = parseYmd(startsOn)
  const end = endsOn ? parseYmd(endsOn) : start
  if (!start || !end) return true
  const limit = Math.min(14, Math.max(0, Math.round((end.getTime() - start.getTime()) / 86_400_000)))
  for (let i = 0; i <= limit; i++) {
    const d = new Date(start.getTime() + i * 86_400_000)
    const dow = d.getUTCDay()
    const isWeekend = dow === 0 || dow === 6
    if (when === 'weekend' && isWeekend) return true
    if (when !== 'weekend' && !isWeekend) return true
  }
  return false
}

function parseYmd(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return null
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
}

/** Whether a feed item (VTeam game, outside session, or outside tournament) fits `when`. */
export function eventMatchesWhen(event: EventWithDetails, when: FeedWhen): boolean {
  if (when === 'any') return true
  if (event._program) return matchesProgramWhen(event._program.starts_on, event._program.ends_on, when)
  return matchesWhen(event.event_date, when)
}
