import type { TeamPassRow } from '../types'

/**
 * Team passes (Dec 5 2026, flow B of "Paying for plus ones"): pure rules shared by the pass
 * picker, the held panel and the host form. The server holds the same limits
 * (`join_with_team_pass`, `set_event_team_pass`).
 */

/** A team pass covers 2–24 spots; 6 (a volleyball side) when the host hasn't said. */
export const MIN_TEAM_SPOTS = 2
export const MAX_TEAM_SPOTS = 24
export const DEFAULT_TEAM_SPOTS = 6

export function clampTeamSpots(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_TEAM_SPOTS
  return Math.min(MAX_TEAM_SPOTS, Math.max(MIN_TEAM_SPOTS, Math.round(n)))
}

/** Spots left in a game, or null when it has no limit. */
export function spotsLeft(max: number | null | undefined, taken: number): number | null {
  return max == null ? null : Math.max(0, max - taken)
}

/** A team pass can be picked only when every one of its spots is free. */
export function teamFits(pass: Pick<TeamPassRow, 'spots'>, left: number | null): boolean {
  return left == null || left >= pass.spots
}

/** What the team pass saves over buying the same spots one by one (0 when it doesn't). */
export function teamSavingsCents(pass: Pick<TeamPassRow, 'spots' | 'price_cents'>, singleCents: number | null): number {
  if (singleCents == null) return 0
  return Math.max(0, pass.spots * singleCents - pass.price_cents)
}

/** The names to send: one per teammate spot, blanks kept so the order stays, trimmed. */
export function teammateNames(drafts: string[], spots: number): string[] {
  return Array.from({ length: Math.max(0, spots - 1) }, (_, i) => (drafts[i] ?? '').trim().slice(0, 40))
}

/** A team's spots can be renamed until the game starts. */
export function canEditTeam(eventDate: string, now: number, cancelled: boolean): boolean {
  const start = Date.parse(eventDate)
  return !cancelled && Number.isFinite(start) && start > now
}

/** An open spot is a held spot nobody's name is on yet. */
export const OPEN_SPOT = 'Open spot'
export function isOpenSpot(name: string): boolean {
  return name.trim() === '' || name.trim() === OPEN_SPOT
}
