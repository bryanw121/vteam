/**
 * Reads for outside-game link previews (#395, `api/outside-page.ts`): one row of
 * `external_sessions` or `external_programs` by id, with the public anon key, so a preview shows
 * exactly what a guest sees. Only `fetch` and import-free app modules.
 */
import { EXTERNAL_PROGRAM_MAX_AGE_MS, EXTERNAL_PROGRAM_SELECT, EXTERNAL_SESSION_SELECT, FEED_WINDOW_DAYS } from '../../constants/events'
import { isPlace, placePattern } from '../../utils/place'
import { isFeedRegion } from '../../utils/feedRegion'
import { placeSlug } from '../../utils/placeSlug'
import { rowId } from '../../utils/urlState'
import type { ExternalProgram, ExternalSession, PlaceSessionRow } from '../../types'
import type { SupabaseRestConfig } from './eventPreview'

const FETCH_TIMEOUT_MS = 3000
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

/** A Skelly id from a link (slugs, not uuids), or null when it isn't one. */
export function outsideId(raw: unknown): string | null {
  const id = rowId.parse(typeof raw === 'string' ? raw : undefined)
  return id || null
}

async function readOne<T>(table: string, select: string, id: string, cfg: SupabaseRestConfig, fetchImpl: FetchLike): Promise<T | null> {
  const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(FETCH_TIMEOUT_MS) : undefined
  const url = `${cfg.url}/rest/v1/${table}?select=${encodeURIComponent(select.replace(/\s+/g, ''))}&id=eq.${encodeURIComponent(id)}&limit=1`
  const res = await fetchImpl(url, {
    headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, Accept: 'application/json' },
    signal,
  })
  if (!res.ok) throw new Error(`PostgREST ${res.status} for ${table}`)
  const rows = (await res.json()) as T[]
  return Array.isArray(rows) && rows[0] ? rows[0] : null
}

/** The session, or null when it's gone (cancelled sessions are deleted by the import). */
export function fetchOutsideSession(id: string, cfg: SupabaseRestConfig, fetchImpl: FetchLike = fetch): Promise<ExternalSession | null> {
  return readOne<ExternalSession>('external_sessions', EXTERNAL_SESSION_SELECT, id, cfg, fetchImpl)
}

/** What's on at a place (#724), soonest first; empty when nothing is listed. */
export async function fetchPlaceSessions(region: string, slug: string, now: Date, cfg: SupabaseRestConfig, fetchImpl: FetchLike = fetch): Promise<PlaceSessionRow[]> {
  const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(FETCH_TIMEOUT_MS) : undefined
  const query = new URLSearchParams({
    select: 'venue,city,title,starts_at,level,price', region: `eq.${region}`, venue: `ilike.${placePattern(slug, '*')}`, canceled: 'eq.false',
    and: `(starts_at.gte.${now.toISOString()},starts_at.lt.${new Date(now.getTime() + FEED_WINDOW_DAYS * 86_400_000).toISOString()})`,
    order: 'starts_at.asc',
  })
  const res = await fetchImpl(`${cfg.url}/rest/v1/external_sessions?${query}`, {
    headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, Accept: 'application/json' },
    signal,
  })
  if (!res.ok) throw new Error(`PostgREST ${res.status} for external_sessions`)
  const rows = (await res.json()) as PlaceSessionRow[]
  return Array.isArray(rows) ? rows.filter(r => isPlace(r.venue, slug)) : []
}

/** PostgREST's page size, and a stop well above what the covered cities list in a month. */
const PLACES_PAGE = 1000
const PLACES_MAX_PAGES = 20

/** Every place with something on in the feed's window, each once (the sitemap). */
export async function fetchPlaces(now: Date, cfg: SupabaseRestConfig, fetchImpl: FetchLike = fetch): Promise<{ region: string; slug: string }[]> {
  const until = new Date(now.getTime() + FEED_WINDOW_DAYS * 86_400_000).toISOString()
  const found = new Map<string, { region: string; slug: string }>()
  let after = ''
  for (let page = 0; page < PLACES_MAX_PAGES; page++) {
    const query = new URLSearchParams({
      select: 'id,region,venue', canceled: 'eq.false', and: `(starts_at.gte.${now.toISOString()},starts_at.lt.${until})`,
      order: 'id.asc', limit: String(PLACES_PAGE), ...(after ? { id: `gt.${after}` } : {}),
    })
    const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(FETCH_TIMEOUT_MS) : undefined
    const res = await fetchImpl(`${cfg.url}/rest/v1/external_sessions?${query}`, {
      headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, Accept: 'application/json' },
      signal,
    })
    if (!res.ok) throw new Error(`PostgREST ${res.status} for external_sessions`)
    const rows = (await res.json()) as Pick<ExternalSession, 'id' | 'region' | 'venue'>[]
    for (const r of rows) {
      const slug = placeSlug(r.venue)
      if (slug && isFeedRegion(r.region)) found.set(`${r.region}/${slug}`, { region: r.region, slug })
    }
    if (rows.length < PLACES_PAGE) break
    after = rows[rows.length - 1].id
  }
  return [...found.values()]
}

/** The leagues and tournaments the app lists (`hooks/programs/api.ts`), for the pages' served text. */
export async function fetchPrograms(now: Date, cfg: SupabaseRestConfig, fetchImpl: FetchLike = fetch): Promise<ExternalProgram[]> {
  const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(FETCH_TIMEOUT_MS) : undefined
  const query = new URLSearchParams({
    select: EXTERNAL_PROGRAM_SELECT.replace(/\s+/g, ''), checked_at: `gte.${new Date(now.getTime() - EXTERNAL_PROGRAM_MAX_AGE_MS).toISOString()}`,
    order: 'starts_on.asc', limit: '500',
  })
  const res = await fetchImpl(`${cfg.url}/rest/v1/external_programs?${query}`, {
    headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, Accept: 'application/json' },
    signal,
  })
  if (!res.ok) throw new Error(`PostgREST ${res.status} for external_programs`)
  const rows = (await res.json()) as ExternalProgram[]
  return Array.isArray(rows) ? rows : []
}

/** The tournament or league, or null when it's gone. */
export function fetchOutsideProgram(id: string, cfg: SupabaseRestConfig, fetchImpl: FetchLike = fetch): Promise<ExternalProgram | null> {
  return readOne<ExternalProgram>('external_programs', EXTERNAL_PROGRAM_SELECT, id, cfg, fetchImpl)
}
