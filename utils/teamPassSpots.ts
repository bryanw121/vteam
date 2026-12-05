// The host form's team pass limits (Dec 5 2026). Its own file: utils/teamPass is for the event
// screen, and a module both the event and host chunks import moves into the first load.

/** A team pass covers 2–24 spots; 6 (a volleyball side) when the host hasn't said. */
export const MIN_TEAM_SPOTS = 2
export const MAX_TEAM_SPOTS = 24
export const DEFAULT_TEAM_SPOTS = 6

export function clampTeamSpots(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_TEAM_SPOTS
  return Math.min(MAX_TEAM_SPOTS, Math.max(MIN_TEAM_SPOTS, Math.round(n)))
}
