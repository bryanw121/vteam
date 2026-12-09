/**
 * The outside session sheet (#348): pure rules for what it shows beside the
 * row itself. No React Native here, so the rules are tested directly.
 */
import { sessionConfirmation } from './externalFreshness'
import { signupHost } from './feedItems'
import type { ExternalSession } from '../types'
import { cityParts } from './cityTime'
import { BOOKING_PLATFORMS, KNOWN_SIGNUP_NAMES } from '../constants/schelagg'

/** How many other dates "Also on" lists. */
export const ALSO_ON_MAX = 4

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

/**
 * Later dates of the same session among `sessions` (the loaded feed): the same source,
 * title and venue, starting after this one, soonest first, at most `max`.
 */
export function alsoOn(session: ExternalSession, sessions: readonly ExternalSession[], max = ALSO_ON_MAX): ExternalSession[] {
  const start = Date.parse(session.starts_at)
  const seen = new Set<string>()
  return sessions
    .filter(s => s.id !== session.id
      && s.source_id === session.source_id
      && norm(s.title) === norm(session.title)
      && norm(s.venue) === norm(session.venue)
      && Date.parse(s.starts_at) > start)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
    // One per start time: a feed can hold the same occurrence twice across loaded months.
    .filter(s => (seen.has(s.starts_at) ? false : (seen.add(s.starts_at), true)))
    .slice(0, max)
}

/**
 * Whether the sheet should read later dates itself (#421): the loaded feed found fewer than
 * `max`. On phones the feed holds only the current week's months, so in the last week of a
 * month next month's dates aren't loaded; a link from another region has none loaded at all.
 */
export function alsoOnNeedsRead(foundInFeed: number, max = ALSO_ON_MAX): boolean {
  return foundInFeed < max
}

/**
 * "Also on" from the loaded feed plus rows read for this session's source (#421). Read rows
 * the feed would hide (a scraped source not confirmed for a week) stay out, as they would
 * in the feed. `today` is the viewer's local date key.
 */
export function mergeAlsoOn(
  session: ExternalSession,
  loaded: readonly ExternalSession[],
  read: readonly ExternalSession[],
  today: string,
  max = ALSO_ON_MAX,
): ExternalSession[] {
  const shown = read.filter(s => sessionConfirmation(s, today).state !== 'hidden')
  return alsoOn(session, [...loaded, ...shown], max)
}

/** What to search for in a maps app: the venue and its city. */
export function directionsQuery(session: Pick<ExternalSession, 'venue' | 'city'>): string {
  return [session.venue, session.city].map(s => s?.trim()).filter(Boolean).join(', ')
}

/**
 * The sign-up button's label: the venue's own wording ("Drop in · $5 at the door", "Book on
 * Volleyworld"), minus the name of a booking system players don't know ("Details on ACTIVE" ->
 * "Details and sign-up", "Register on LeagueApps" -> "Register"), else plain "Sign up".
 */
/** "Details on ACTIVE" -> { verb: 'Details', name: 'ACTIVE' }; null when the label names no site. */
function labelParts(label: string): { verb: string; name: string } | null {
  const m = label.trim().match(/^(.+?)\s+(?:on|with|via)\s+(.+)$/i)
  return m ? { verb: m[1].trim(), name: m[2].trim() } : null
}

/**
 * The site or group a sign-up label names that vteam has no decision for yet (neither a known
 * name nor a booking system to hide), else null. "Book on Volleyworld" -> null; "Book on Zzz" -> "Zzz".
 */
export function unknownSignupName(label: string | null | undefined): string | null {
  const parts = label ? labelParts(label) : null
  if (!parts) return null
  const name = parts.name.toLowerCase()
  return BOOKING_PLATFORMS.includes(name) || KNOWN_SIGNUP_NAMES.includes(name) ? null : parts.name
}

export function signupButtonLabel(session: Pick<ExternalSession, 'signup_label' | 'signup_url'>): string | null {
  if (!session.signup_url && !session.signup_label?.trim()) return null
  const label = session.signup_label?.trim()
  if (!label) return 'Sign up'
  const parts = labelParts(label)
  if (!parts || !BOOKING_PLATFORMS.includes(parts.name.toLowerCase())) return label
  return /^details$/i.test(parts.verb) ? 'Details and sign-up' : parts.verb
}

/**
 * The sheet's footer: who lists it and when it was last confirmed at its source.
 * "Listed on reclub.co · checked today" / "· checked 2 days ago". A stale session's warning
 * has its own row in the sheet (sessionConfirmation), so the footer then says only where.
 */
export function listedLine(session: Pick<ExternalSession, 'source_id' | 'verified_at' | 'signup_url'>, today: string): string {
  const confirmation = sessionConfirmation(session, today)
  return listedFrom(session.signup_url, confirmation.note ? null : session.verified_at, today, 'Listed by the venue')
}

/**
 * The footer under every outside sheet (#624, sessions and programs alike): "Listed on <host> ·
 * checked today / yesterday / N days ago", or just where it's listed when there's no check date.
 */
export function listedFrom(url: string | null | undefined, checkedAt: string | null | undefined, today: string, noUrl = 'Listed by the organizer'): string {
  const where = url ? `Listed on ${signupHost(url)}` : noUrl
  const v = checkedAt?.slice(0, 10)
  if (!v || !/^\d{4}-\d\d-\d\d$/.test(v)) return where
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${v}T00:00:00Z`)) / 86_400_000)
  const when = days <= 0 ? 'checked today' : days === 1 ? 'checked yesterday' : `checked ${days} days ago`
  return `${where} · ${when}`
}

/**
 * The time a feed card shows: when it starts, "6:00pm", never a range (Nov 30 2026: "6:00pm to 12"
 * crowded the tile; the end is on the event page and in the session sheet). In the city, like
 * every other card (#527: it was the phone's time).
 */
export function cardStartTime(startsAt: string): string {
  const { hour, minute } = cityParts(new Date(startsAt))
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')}${hour < 12 ? 'am' : 'pm'}`
}
