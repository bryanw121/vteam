import { normalizeExternalSessions } from '../../utils/feedItems'
import type { EventWithDetails, ExternalProgram, ExternalSession, MemberSearchResult, ProgramsForRegion, SearchHost, SearchPerson } from '../../types'

/** What Search shows and in which order (#730): plain functions, no React or Supabase. */

/** Lower case, "co-ed" and "coed" alike, an "s" at the end ignored ("leagues" finds a league). */
const plain = (s: string) => s.toLowerCase().replace(/[-‐–]/g, '')
const words = (q: string) => plain(q).split(/\s+/).filter(Boolean).map(w => (w.length > 3 ? w.replace(/s$/, '') : w))

/**
 * Leagues and tournaments in the city whose title, organizer, venue or kind has every word of `q`,
 * tournaments first (soonest first), then leagues (soonest deadline first), as their own screens list them.
 */
export function programsNamed(programs: ProgramsForRegion | null, q: string): ExternalProgram[] {
  const wanted = words(q)
  if (!programs || !wanted.length) return []
  return [...programs.tournaments, ...programs.leagues].filter(p => {
    const text = plain([p.title, p.org, p.venue, p.kind].filter(Boolean).join(' '))
    return wanted.every(w => text.includes(w))
  })
}

/** vteam games and outside sessions in one list: soonest first, or newest first for past games. */
export function gamesByTime(events: readonly EventWithDetails[], external: readonly ExternalSession[], newestFirst: boolean): EventWithDetails[] {
  return [...events, ...normalizeExternalSessions([...external])]
    .sort((a, b) => (newestFirst ? -1 : 1) * a.event_date.localeCompare(b.event_date))
}

/** Hosts of upcoming games first, then other players, nobody twice and nobody the viewer blocked. */
export function peopleNamed(hosts: readonly SearchHost[], players: readonly MemberSearchResult[], blocked: ReadonlySet<string>): SearchPerson[] {
  const hosting = new Set(hosts.map(h => h.id))
  return [...hosts, ...players.filter(p => !hosting.has(p.id)).map(p => ({ ...p, upcoming: 0 }))].filter(p => !blocked.has(p.id))
}
