import { cityDate } from '../../utils/cityTime'
import type { ClubPollOption } from '../../types'

/**
 * Club poll rules (#673): plain functions, no React or Supabase (layers, docs/agents/layout.md).
 */

/** A game made from a time poll starts titled "<club>: <weekday> game", not the poll's question. */
export function pollGameTitle(clubName: string | null | undefined, startsAt: string | null | undefined): string | null {
  const club = clubName?.trim()
  if (!club) return null
  const t = startsAt ? Date.parse(startsAt) : NaN
  if (!Number.isFinite(t)) return club
  return `${club}: ${cityDate(t, { weekday: 'short' })} game`.slice(0, 100)
}

/** The members who picked an option, other than the viewer (the owner hosting it is never told). */
export function votersOtherThan(option: Pick<ClubPollOption, 'club_poll_votes'>, viewerId: string | null): number {
  return option.club_poll_votes.filter(v => v.user_id !== viewerId).length
}
