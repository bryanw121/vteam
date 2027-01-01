import type { Tournament, TournamentTeam } from '../../types'

/**
 * The rules for a tournament page, as plain functions (no React, no Supabase). The Overview and
 * Teams tabs draw what these decide (refactor 12/12).
 */

/** The fewest solo sign-ups the organizer needs before Make teams shows (#282). */
export const MAKE_TEAMS_MIN_SIGNUPS = 2

/** Players and teams with no team yet: free agents, or solo sign-ups in a solo tournament (#282). */
export function freeAgentTeams<T extends Pick<TournamentTeam, 'status'>>(teams: readonly T[]): T[] {
  return teams.filter(t => t.status === 'free_agent')
}

/** How many players signed up solo: 0 unless the tournament takes solo sign-ups. */
export function soloSignupCount(tournament: Pick<Tournament, 'team_mode'>, teams: readonly Pick<TournamentTeam, 'status'>[]): number {
  return tournament.team_mode === 'solo' ? freeAgentTeams(teams).length : 0
}

/** The organizer (online) can make the teams once enough players signed up solo. */
export function canMakeTeams(manages: boolean, solo: boolean, signups: number): boolean {
  return manages && solo && signups >= MAKE_TEAMS_MIN_SIGNUPS
}

/** The solo sign-up card: for a player not yet on a made team, while sign-ups are open or once they are on the list. */
export function showsSoloSignup(
  tournament: Pick<Tournament, 'team_mode'>,
  myTeam: Pick<TournamentTeam, 'status'> | null,
  registrationOpen: boolean,
): boolean {
  return tournament.team_mode === 'solo' && (!myTeam || myTeam.status === 'free_agent') && (registrationOpen || !!myTeam)
}

/** The "your team" card: a player (not the organizer) on a team, not just on a solo sign-up list. */
export function showsMyTeamCard(
  tournament: Pick<Tournament, 'team_mode'>,
  myTeam: Pick<TournamentTeam, 'status'> | null,
  isCreator: boolean,
): boolean {
  return !isCreator && !!myTeam && !(tournament.team_mode === 'solo' && myTeam.status === 'free_agent')
}

/** What the "your team" card says the team's standing is. */
export function myTeamStatusLabel(status: TournamentTeam['status']): string {
  if (status === 'free_agent') return 'Registered as a free agent'
  if (status === 'waitlisted') return 'On the waitlist'
  return 'Registered'
}
