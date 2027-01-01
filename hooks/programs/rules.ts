import { LIVE_SCORES_MIN_REFRESH_MS } from '../../constants/liveScores'
import type { ExternalProgram, ExternalSession, FreeAgentCount, OutsideSessionLookup, SessionLinkDecision } from '../../types'

/** The rules for volleyball outside vteam, as plain functions (no React, no Supabase). */

/** What a `?session=` link shows: the feed's own copy, else the one read by id unless it is over or not there. */
export function outsideSessionLookup(
  id: string,
  fromFeed: ExternalSession | null,
  read: { data: ExternalSession | null | undefined; settled: boolean },
  nowMs: number,
): OutsideSessionLookup {
  if (!id) return { session: null, loading: false, missing: false }
  if (fromFeed) return { session: fromFeed, loading: false, missing: false }
  const usable = read.data && Date.parse(read.data.ends_at ?? read.data.starts_at) > nowMs ? read.data : null
  return { session: usable, loading: !read.settled, missing: read.settled && !usable }
}

/** Where "open anyway" goes: a moved session's new sign-up link when it has one, else the session's own. */
export function openAnywayUrl(finding: Exclude<SessionLinkDecision, { action: 'open' }> | null, url: string | null): string | null {
  return finding?.kind === 'changed' && finding.signupUrl ? finding.signupUrl : url
}

/** Each program once, sorted, so the same list shares a cache entry. */
export function countedProgramIds(programIds: readonly string[]): string[] {
  return [...new Set(programIds)].sort()
}

/** Players looking, by program id. */
export function freeAgentCountMap(rows: readonly FreeAgentCount[]): Map<string, number> {
  return new Map(rows.map(r => [r.program_id, r.n]))
}

/** How often an open scores screen asks again: the Sheet's own pace, never under our floor. */
export function sheetRefreshMs(refreshSeconds: number | null | undefined): number {
  return Math.max(LIVE_SCORES_MIN_REFRESH_MS, (refreshSeconds ?? 0) * 1000)
}

/** What a program card's link says: sign up while the organizer takes sign-ups, else go and see it there. */
export function programSignupLabel(program: Pick<ExternalProgram, 'status' | 'org'>): string {
  return program.status === 'closed' || program.status === 'full' ? `See it at ${program.org}` : `Sign up with ${program.org}`
}
