import { supabase } from '../../../lib/supabase'
import { DATED_TOURNAMENT_SELECT, MY_TEAM_TOURNAMENTS_SELECT, WHOLE_TOURNAMENT_SELECT } from '../../../constants/offlineTournamentSelects'
import { matchFromRow, myTeamOf, poolFromRow, teamFromRow } from '../api'
import type {
  OfflineTournament, SetScore, Tournament, TournamentCommentWithAuthor, TournamentDivisionRow, TournamentPrize, TournamentRules, TournamentTeam,
} from '../../../types'

type Dated = Pick<Tournament, 'id' | 'start_date' | 'status'>

/** The tournaments the viewer hosts or has a team in (a solo sign-up is one) that started after `since`. */
export async function fetchMyTournaments(userId: string, since: string): Promise<Dated[]> {
  const [teams, hosted] = await Promise.all([
    supabase.from('tournament_team_members').select(MY_TEAM_TOURNAMENTS_SELECT)
      .eq('user_id', userId).gte('tournament_teams.tournaments.start_date', since).limit(25),
    supabase.from('tournaments').select(DATED_TOURNAMENT_SELECT).eq('created_by', userId).gte('start_date', since).limit(25),
  ])
  const error = teams.error ?? hosted.error
  if (error) throw error
  const joined = (teams.data as unknown as { tournament_teams: { tournaments: Dated } }[]).map(r => r.tournament_teams.tournaments)
  return [...new Map([...joined, ...(hosted.data as Dated[])].map(t => [t.id, t])).values()]
}

type WholeRow = Tournament & {
  tournament_rules: TournamentRules | TournamentRules[] | null
  tournament_prizes: TournamentPrize[]
  tournament_teams: (TournamentTeam & { tournament_team_members: unknown[] | null })[]
  tournament_matches: { round: number; match_number: number; tournament_sets: SetScore[] | null }[]
  tournament_pools: Parameters<typeof poolFromRow>[0][]
  tournament_divisions: TournamentDivisionRow[]
  tournament_comments: TournamentCommentWithAuthor[]
}

const byOrder = (a: { display_order: number }, b: { display_order: number }) => a.display_order - b.display_order
const byCreated = (a: { created_at: string }, b: { created_at: string }) => a.created_at.localeCompare(b.created_at)

/** The tournament page's reads for several tournaments, in one request however many there are. */
export async function fetchWholeTournaments(ids: string[], userId: string): Promise<OfflineTournament[]> {
  const { data, error } = await supabase.from('tournaments').select(WHOLE_TOURNAMENT_SELECT)
    .in('id', ids).eq('tournament_comments.is_announcement', true)
  if (error) throw error
  const savedAt = Date.now()
  return (data as unknown as WholeRow[]).map(({
    tournament_rules, tournament_prizes, tournament_teams, tournament_matches, tournament_pools, tournament_divisions, tournament_comments, ...tournament
  }) => {
    const teams = [...tournament_teams].sort(byCreated).map(teamFromRow)
    const mine = myTeamOf(teams.filter(t => t.members.some(m => m.user_id === userId)))
    const { members, ...team } = mine ?? { members: [] }
    return {
      savedAt,
      tournament,
      rules: (Array.isArray(tournament_rules) ? tournament_rules[0] : tournament_rules) ?? null,
      prizes: [...tournament_prizes].sort(byOrder),
      teams,
      matches: [...tournament_matches].sort((a, b) => a.round - b.round || a.match_number - b.match_number).map(matchFromRow),
      pools: [...tournament_pools].sort(byOrder).map(poolFromRow),
      divisions: [...tournament_divisions].sort(byOrder),
      announcements: [...tournament_comments].sort(byCreated),
      mine: { team: mine ? team as TournamentTeam : null, profile: members.find(m => m.user_id === userId)?.profiles ?? null },
    }
  })
}
