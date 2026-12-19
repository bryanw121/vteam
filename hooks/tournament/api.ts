import { supabase } from '../../lib/supabase'
import { getQueryData, queryKey } from '../../lib/query'
import { DEFAULT_TIEBREAKERS } from '../../lib/tournamentStandings'
import { COMMENTS_PAGE, keepLoadedOlder, mergeComments, missingParentIds, pageFromNewestFirst } from '../../utils/commentPages'
import { searchMembers } from '../../lib/memberSearch'
import { publicTournamentView } from '../../utils/publicTournament'
import type {
  PublicTournamentPayload, PublicTournamentView, GeneratedSchedule, MyRegistration, PendingInvite, Podium, DivisionPodium, TournamentDivisionRow, SetScore, UserTrophy, TablesInsert, TimedBracketMatch, Tournament, TournamentCommentWithAuthor,
  TournamentCommentsPage, TournamentCore, TournamentInviteCandidate, TournamentJoinRequestWithRequester, TournamentMatchRow,
  TournamentPoolWithTeams, TournamentPrize, TournamentResultWrites, TournamentRules, TournamentStatus, TournamentTeam,
  TournamentTeamWithRoster, TournamentViewer,
} from '../../types'

/**
 * Every Supabase call the tournament detail screen makes. Reads return data and
 * writes return nothing useful; both THROW on a Supabase `{ error }` so callers
 * (useQuery fetchers, useMutation fns) see failures instead of swallowing them.
 */

// ─── Query keys ───────────────────────────────────────────────────────────────

export const tournamentKeys = {
  /** Prefix: every cached read for this tournament. */
  all: (id: string) => queryKey('tournament', id),
  core: (id: string) => queryKey('tournament', id, 'core'),
  teams: (id: string) => queryKey('tournament', id, 'teams'),
  comments: (id: string) => queryKey('tournament', id, 'comments'),
  matches: (id: string) => queryKey('tournament', id, 'matches'),
  pools: (id: string) => queryKey('tournament', id, 'pools'),
  /** Divisions (#623): Gold, Silver… each with a bracket and podium of its own. */
  divisions: (id: string) => queryKey('tournament', id, 'divisions'),
  /** The device's copy this page opened on (#556), never fetched. */
  saved: (id: string) => queryKey('tournament', id, 'saved'),
  /** The public copy (guests and players outside the club). */
  public: (id: string) => queryKey('tournament', id, 'public'),
  mine: (id: string, userId: string | null) => queryKey('tournament', id, 'mine', userId),
  /** Prefix covering `mine` for any user. */
  minePrefix: (id: string) => queryKey('tournament', id, 'mine'),
}

// ─── Select lists (explicit columns, no select('*')) ──────────────────────────

const TOURNAMENT_BASE_COLUMNS =
  'id, club_id, created_by, title, description, location, skill_levels, start_date, registration_deadline, status, format, bracket_type, max_teams, min_roster_size, max_roster_size, teams_advance_per_pool, has_refs, price, venmo_handle, schedule_published, match_duration_minutes, break_duration_minutes, num_courts, schedule_generated_at, published_at, cancelled_at, created_at'

/** With how teams form (#282): solo sign-up, team size and the organizer's pins. */
export const TOURNAMENT_COLUMNS = `${TOURNAMENT_BASE_COLUMNS}, team_mode, team_size, team_pins`

const RULES_BASE_COLUMNS =
  'tournament_id, starting_score, winning_score, deciding_set_score, win_by_margin, point_cap, sets_to_win'

export const RULES_COLUMNS = `${RULES_BASE_COLUMNS}, tiebreakers, third_place_match`

export const PRIZE_COLUMNS = 'id, tournament_id, place_label, description, amount, display_order, created_at'

export const TEAM_COLUMNS =
  'id, tournament_id, name, captain_user_id, status, is_locked, seed, is_approved, is_paid, created_at'

export const TEAMS_WITH_ROSTER_SELECT = `
  ${TEAM_COLUMNS},
  tournament_team_members (
    id, team_id, user_id, is_captain, joined_at,
    profiles!tournament_team_members_user_id_fkey (id, username, first_name, last_name, avatar_url, skill_level, position)
  )
`

const MY_MEMBERSHIP_SELECT = `team_id, tournament_teams!inner(${TEAM_COLUMNS})`

export const COMMENT_SELECT =
  'id, tournament_id, user_id, body, parent_id, mentions, is_announcement, edited_at, deleted_at, created_at, profiles!tournament_comments_user_id_fkey(id, username, first_name, last_name, avatar_url, selected_border)'

export const MATCH_COLUMNS =
  'id, tournament_id, pool_id, stage, round, match_number, team_a_id, team_b_id, court, scheduled_at, status, winner_id, bracket_round_name, is_losers_bracket, ref_team_id, division_id, tournament_sets(set_number, team_a_score, team_b_score)'

export const DIVISION_COLUMNS = 'id, name, display_order, bracket_type, third_place_match'

export const POOL_SELECT = 'id, name, display_order, tournament_pool_teams(team_id)'

const INVITE_SELECT = 'id, tournament_id, team_id, inviter_id, invitee_id, status, created_at, tournament_teams!inner(name)'

const JOIN_REQUEST_SELECT =
  'id, tournament_id, team_id, requester_id, status, created_at, profiles!tournament_team_join_requests_requester_id_fkey(id, username, first_name, last_name, skill_level, position)'

// ─── Helpers ──────────────────────────────────────────────────────────────────

type Result<T> = { data: T; error: { message: string } | null }

/** Await a PostgREST call; throw its error, otherwise hand back `data`. */
async function ok<T>(call: PromiseLike<Result<T>>): Promise<T> {
  const { data, error } = await call
  if (error) throw error
  return data
}

/**
 * For update/delete: RLS turns a forbidden write into "0 rows, no error". Ask for
 * the touched ids and treat an empty answer as a failure so the user is told.
 */
async function mustAffect(call: PromiseLike<Result<{ id: string }[] | null>>, what = 'That change'): Promise<void> {
  const rows = await ok(call)
  if (!rows || rows.length === 0) throw new Error(`${what} was not saved. You may not have permission, or it no longer exists.`)
}

// ─── Rows → what the page draws (also for the copy kept offline, ./offline/api) ──

export function teamFromRow({ tournament_team_members, ...team }: { tournament_team_members: unknown[] | null }): TournamentTeamWithRoster {
  return { ...team, members: tournament_team_members ?? [] } as unknown as TournamentTeamWithRoster
}

export function matchFromRow({ tournament_sets, ...m }: { tournament_sets: SetScore[] | null }): TournamentMatchRow {
  return { ...m, sets: [...(tournament_sets ?? [])].sort((a, b) => a.set_number - b.set_number) } as unknown as TournamentMatchRow
}

export function poolFromRow(p: { id: string; name: string; display_order: number; tournament_pool_teams: { team_id: string }[] | null }): TournamentPoolWithTeams {
  return { id: p.id, name: p.name, display_order: p.display_order, team_ids: (p.tournament_pool_teams ?? []).map(t => t.team_id) }
}

/** Of the teams the viewer is on (normally one): a real team beats a free-agent entry. */
export function myTeamOf<T extends Pick<TournamentTeam, 'status'>>(teams: T[]): T | null {
  return teams.find(t => t.status !== 'free_agent') ?? teams[0] ?? null
}

// ─── Reads ────────────────────────────────────────────────────────────────────

/** Postgres "undefined column" / PostgREST "no such function": the database is older than this build. */
const isMissingSchema = (e: { code?: string } | null) => e?.code === '42703' || e?.code === 'PGRST202' || e?.code === 'PGRST204'

/**
 * Rules, including the host settings added with trophies (tiebreakers, third-place
 * match). While a deploy is ahead of that migration the old columns are read and
 * the settings take their defaults, so the page keeps working.
 */
async function fetchRules(id: string): Promise<TournamentRules | null> {
  // With each later phase's own rules (#404); before that migration, the rules without them.
  const withPhases = await supabase.from('tournament_rules').select(`${RULES_COLUMNS}, phase_rules`).eq('tournament_id', id).maybeSingle()
  if (!withPhases.error) return withPhases.data as TournamentRules | null
  if (!isMissingSchema(withPhases.error)) throw withPhases.error
  const res = await supabase.from('tournament_rules').select(RULES_COLUMNS).eq('tournament_id', id).maybeSingle()
  if (!res.error) return res.data as TournamentRules | null
  if (!isMissingSchema(res.error)) throw res.error
  const old = await ok(supabase.from('tournament_rules').select(RULES_BASE_COLUMNS).eq('tournament_id', id).maybeSingle())
  return old ? { ...old, tiebreakers: [...DEFAULT_TIEBREAKERS], third_place_match: false, pool_sets_played: null } : null
}

/**
 * The tournament row. While a deploy is ahead of the #282 migration, the older
 * columns are read and it is a captains tournament, as every one was then.
 */
async function fetchTournamentRow(id: string) {
  const res = await supabase.from('tournaments').select(TOURNAMENT_COLUMNS).eq('id', id).maybeSingle()
  if (!res.error) return res.data
  if (!isMissingSchema(res.error)) throw res.error
  const old = await ok(supabase.from('tournaments').select(TOURNAMENT_BASE_COLUMNS).eq('id', id).maybeSingle())
  return old ? { ...old, team_mode: 'captains', team_size: null, team_pins: [] } : null
}

export async function fetchTournamentCore(id: string): Promise<TournamentCore> {
  const [tournament, rules, prizes] = await Promise.all([
    fetchTournamentRow(id),
    fetchRules(id),
    ok(supabase.from('tournament_prizes').select(PRIZE_COLUMNS).eq('tournament_id', id).order('display_order')),
  ])
  return {
    // `status`/`format`/… come back as `string`; the DB CHECK constraints guarantee the unions.
    tournament: tournament as Tournament | null,
    rules,
    prizes: (prizes ?? []) satisfies TournamentPrize[],
  }
}

export async function fetchTeams(id: string): Promise<TournamentTeamWithRoster[]> {
  const data = await ok(
    supabase.from('tournament_teams').select(TEAMS_WITH_ROSTER_SELECT).eq('tournament_id', id).order('created_at'),
  )
  return (data ?? []).map(teamFromRow)
}

/**
 * One page of the discussion (newest COMMENTS_PAGE, oldest first). The first
 * page also carries every announcement, since the Overview tab lists them all
 * however old. Parents of replies older than the page come in one `IN` query.
 */
export async function fetchCommentsPage(id: string, before?: string): Promise<TournamentCommentsPage> {
  let pageQuery = supabase
    .from('tournament_comments')
    .select(COMMENT_SELECT)
    .eq('tournament_id', id)
    .order('created_at', { ascending: false })
    .limit(COMMENTS_PAGE + 1)
  if (before) pageQuery = pageQuery.lt('created_at', before)
  const [newestFirst, announcements] = await Promise.all([
    ok(pageQuery),
    before
      ? Promise.resolve([])
      : ok(supabase.from('tournament_comments').select(COMMENT_SELECT).eq('tournament_id', id).eq('is_announcement', true)),
  ])
  const page = pageFromNewestFirst((newestFirst ?? []) as TournamentCommentWithAuthor[])
  const rows = mergeComments((announcements ?? []) as TournamentCommentWithAuthor[], page.rows)
  const missing = missingParentIds(rows)
  const parents = missing.length
    ? ((await ok(supabase.from('tournament_comments').select(COMMENT_SELECT).in('id', missing))) ?? []) as TournamentCommentWithAuthor[]
    : []
  return { ...page, rows: mergeComments(parents, rows) }
}

/** The newest page, keeping older pages already loaded (writes invalidate this key). */
export async function fetchComments(id: string): Promise<TournamentCommentsPage> {
  const latest = await fetchCommentsPage(id)
  return keepLoadedOlder(getQueryData<TournamentCommentsPage>(tournamentKeys.comments(id)), latest)
}

export async function fetchMatches(id: string): Promise<TournamentMatchRow[]> {
  const data = await ok(
    supabase.from('tournament_matches').select(MATCH_COLUMNS).eq('tournament_id', id).order('round').order('match_number'),
  )
  return (data ?? []).map(matchFromRow)
}

/** The tournament's divisions in display order (#623); empty for most tournaments. */
export async function fetchDivisions(id: string): Promise<TournamentDivisionRow[]> {
  const data = await ok(
    supabase.from('tournament_divisions').select(DIVISION_COLUMNS)
      .eq('tournament_id', id).order('display_order'),
  )
  return (data ?? []) as TournamentDivisionRow[]
}

export async function fetchPools(id: string): Promise<TournamentPoolWithTeams[]> {
  const data = await ok(supabase.from('tournament_pools').select(POOL_SELECT).eq('tournament_id', id).order('display_order'))
  return (data ?? []).map(poolFromRow)
}

/**
 * The page for someone who can't read the tournament tables (a guest, or a
 * player outside the club): the one public door, `get_public_tournament()`.
 * null = no such tournament, or still a draft.
 */
export async function fetchPublicTournament(id: string): Promise<PublicTournamentView | null> {
  const data = await ok(supabase.rpc('get_public_tournament', { p_id: id }))
  return publicTournamentView(data as PublicTournamentPayload | null)
}

/**
 * The viewer's own slice: name (for the Venmo note), their team, pending invitations to
 * them and the join requests they may act on. All four are independent, so one round trip.
 * Join requests rely on RLS: a captain sees their team's, the organizer sees every one.
 */
export async function fetchMyRegistration(id: string, userId: string): Promise<MyRegistration> {
  const [profile, memberships, invites, requests] = await Promise.all([
    ok(supabase.from('profiles').select('id, username, first_name, last_name').eq('id', userId).maybeSingle()),
    ok(
      supabase.from('tournament_team_members').select(MY_MEMBERSHIP_SELECT)
        .eq('user_id', userId).eq('tournament_teams.tournament_id', id),
    ),
    ok(
      supabase.from('tournament_team_invitations').select(INVITE_SELECT)
        .eq('invitee_id', userId).eq('tournament_id', id).eq('status', 'pending'),
    ),
    ok(
      supabase.from('tournament_team_join_requests').select(JOIN_REQUEST_SELECT)
        .eq('tournament_id', id).eq('status', 'pending').neq('requester_id', userId),
    ),
  ])

  const team = myTeamOf((memberships ?? []).map(m => m.tournament_teams as TournamentTeam).filter(Boolean))

  return {
    profile: (profile ?? null) as TournamentViewer | null,
    team,
    invites: (invites ?? []).map(inv => ({
      id: inv.id, tournament_id: inv.tournament_id, team_id: inv.team_id, inviter_id: inv.inviter_id,
      invitee_id: inv.invitee_id, status: inv.status, created_at: inv.created_at,
      team_name: inv.tournament_teams?.name ?? 'Unknown Team',
    })) as PendingInvite[],
    joinRequests: (requests ?? []).map(r => ({
      id: r.id, tournament_id: r.tournament_id, team_id: r.team_id, requester_id: r.requester_id,
      status: r.status, created_at: r.created_at, requester: r.profiles ?? null,
    })) as TournamentJoinRequestWithRequester[],
  }
}

export async function searchProfiles(term: string, excludeUserId: string | null): Promise<TournamentInviteCandidate[]> {
  const rows = await searchMembers(term, { limit: 20, exclude: [excludeUserId] })
  return rows.map(r => ({ id: r.id, username: r.username, first_name: r.first_name, last_name: r.last_name, avatar_url: r.avatar_url }))
}

// ─── Registration & teams ─────────────────────────────────────────────────────

export async function registerTeam(args: { tournamentId: string; userId: string; name: string; freeAgent: boolean }): Promise<void> {
  const { tournamentId, userId, name, freeAgent } = args
  const team = await ok(
    supabase.from('tournament_teams')
      .insert({ tournament_id: tournamentId, name, captain_user_id: userId, status: freeAgent ? 'free_agent' : 'registered' })
      .select('id').single(),
  )
  if (!team) throw new Error('Registration failed. Please try again.')
  const { error } = await supabase.from('tournament_team_members')
    .insert({ team_id: team.id, user_id: userId, is_captain: !freeAgent })
  if (error) {
    // Don't leave a captain-less empty team behind (best effort; the original error is what matters).
    await supabase.from('tournament_teams').delete().eq('id', team.id)
    throw error
  }
}

export async function withdrawTeam(teamId: string): Promise<void> {
  await mustAffect(supabase.from('tournament_teams').delete().eq('id', teamId).select('id'), 'Withdrawal')
}

/** One transaction: leave my free-agent entry, join the inviting team, mark accepted. */
export async function acceptInvite(inviteId: string): Promise<void> {
  await ok(supabase.rpc('accept_tournament_invite', { p_invite_id: inviteId }))
}

export async function declineInvite(inviteId: string): Promise<void> {
  await mustAffect(supabase.from('tournament_team_invitations').update({ status: 'declined' }).eq('id', inviteId).select('id'))
}

export async function sendInvite(args: { tournamentId: string; teamId: string; inviterId: string; inviteeId: string }): Promise<void> {
  await ok(supabase.from('tournament_team_invitations').insert({
    tournament_id: args.tournamentId, team_id: args.teamId, inviter_id: args.inviterId, invitee_id: args.inviteeId,
  }))
}

export async function sendJoinRequest(args: { tournamentId: string; teamId: string; userId: string }): Promise<void> {
  await ok(supabase.from('tournament_team_join_requests').insert({
    tournament_id: args.tournamentId, team_id: args.teamId, requester_id: args.userId,
  }))
}

/**
 * Add the requester to the team first, then close the request, then dissolve their
 * free-agent entry. Each step is checked and the first two are retry-safe (idempotent
 * upsert + update), so a mid-way failure never leaves the player on no team.
 * The last delete is best effort: RLS only lets the free agent or the organizer remove it.
 */
export async function approveJoinRequest(args: { tournamentId: string; requestId: string; requesterId: string; teamId: string }): Promise<void> {
  const { tournamentId, requestId, requesterId, teamId } = args
  const existing = await ok(
    supabase.from('tournament_team_members').select('team_id, tournament_teams!inner(status)')
      .eq('user_id', requesterId).eq('tournament_teams.tournament_id', tournamentId),
  )
  const freeAgentTeamIds = (existing ?? [])
    .filter(r => r.tournament_teams?.status === 'free_agent' && r.team_id !== teamId)
    .map(r => r.team_id)

  await ok(supabase.from('tournament_team_members')
    .upsert({ team_id: teamId, user_id: requesterId, is_captain: false }, { onConflict: 'team_id,user_id', ignoreDuplicates: true }))
  await mustAffect(supabase.from('tournament_team_join_requests').update({ status: 'approved' }).eq('id', requestId).select('id'))
  if (freeAgentTeamIds.length > 0) {
    await ok(supabase.from('tournament_teams').delete().in('id', freeAgentTeamIds))
  }
}

export async function declineJoinRequest(requestId: string): Promise<void> {
  await mustAffect(supabase.from('tournament_team_join_requests').update({ status: 'declined' }).eq('id', requestId).select('id'))
}

export async function setTeamFlag(teamId: string, patch: { is_approved: true } | { is_paid: true }): Promise<void> {
  await mustAffect(supabase.from('tournament_teams').update(patch).eq('id', teamId).select('id'), 'The team update')
}

export async function removeTeam(teamId: string): Promise<void> {
  await mustAffect(supabase.from('tournament_teams').delete().eq('id', teamId).select('id'), 'Removing the team')
}

export async function movePlayer(args: { fromTeamId: string; userId: string; toTeamId: string }): Promise<void> {
  await mustAffect(
    supabase.from('tournament_team_members').update({ team_id: args.toTeamId })
      .eq('team_id', args.fromTeamId).eq('user_id', args.userId).select('id'),
    'Moving the player',
  )
}

export async function assignFreeAgent(args: { freeAgentTeamId: string; userId: string; targetTeamId: string }): Promise<void> {
  await movePlayer({ fromTeamId: args.freeAgentTeamId, userId: args.userId, toTeamId: args.targetTeamId })
  await ok(supabase.from('tournament_teams').delete().eq('id', args.freeAgentTeamId))
}

// ─── Tournament, schedule, prizes ─────────────────────────────────────────────

export async function publishTournament(id: string): Promise<void> {
  await mustAffect(
    supabase.from('tournaments').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', id).select('id'),
    'Publishing',
  )
}

export async function publishSchedule(id: string): Promise<void> {
  await mustAffect(supabase.from('tournaments').update({ schedule_published: true }).eq('id', id).select('id'), 'Publishing the schedule')
}

function bracketInsertRows(tournamentId: string, rows: readonly TimedBracketMatch[]): TablesInsert<'tournament_matches'>[] {
  return rows.map(r => ({
    tournament_id: tournamentId,
    stage: r.stage,
    round: r.round,
    match_number: r.match_number,
    is_losers_bracket: r.is_losers_bracket,
    bracket_round_name: r.bracket_round_name,
    team_a_id: r.team_a_id,
    team_b_id: r.team_b_id,
    court: r.court,
    scheduled_at: r.scheduled_at,
    status: r.status,
  }))
}

/**
 * Replace the schedule. The RPC swaps matches and pools in one transaction and
 * stamps schedule_generated_at; it does not take referees or losers-bracket
 * flags, so those follow: one update per referee team (pool and round-robin
 * match numbers are unique, so they identify the new rows), then one insert of
 * the bracket rows. Re-running the whole thing is safe (the RPC starts over).
 */
export async function replaceSchedule(tournamentId: string, schedule: GeneratedSchedule): Promise<number> {
  const count = await ok(supabase.rpc('replace_tournament_schedule', {
    p_tournament_id: tournamentId,
    p_matches: schedule.matches,
    p_pools: schedule.pools,
  }))

  const byRef = new Map<string, number[]>()
  for (const m of schedule.matches) {
    if (m.ref_team_id) byRef.set(m.ref_team_id, [...(byRef.get(m.ref_team_id) ?? []), m.match_number])
  }
  if (byRef.size > 0) {
    await Promise.all([...byRef].map(([refId, numbers]) => ok(
      supabase.from('tournament_matches').update({ ref_team_id: refId })
        .eq('tournament_id', tournamentId).neq('stage', 'bracket').in('match_number', numbers),
    )))
  }

  if (schedule.bracket.length > 0) {
    await ok(supabase.from('tournament_matches').insert(bracketInsertRows(tournamentId, schedule.bracket)))
  }
  return (typeof count === 'number' ? count : schedule.matches.length) + schedule.bracket.length
}

/**
 * Create (or recreate) the elimination bracket after pool play: remove any
 * unplayed bracket rows, then insert the new ones. Refused when a bracket match
 * already has a result, so recorded games are never thrown away.
 */
export async function seedBracket(tournamentId: string, rows: readonly TimedBracketMatch[]): Promise<void> {
  const played = await ok(
    supabase.from('tournament_matches').select('id')
      .eq('tournament_id', tournamentId).eq('stage', 'bracket').not('winner_id', 'is', null).limit(1),
  )
  if ((played ?? []).length > 0) throw new Error('The bracket already has results, so it can no longer be reseeded.')
  await ok(supabase.from('tournament_matches').delete().eq('tournament_id', tournamentId).eq('stage', 'bracket'))
  await ok(supabase.from('tournament_matches').insert(bracketInsertRows(tournamentId, rows)))
}

/**
 * Record a result: replace the match's set scores, mark it completed with the
 * winner, move teams into the bracket slots it feeds, then update the
 * tournament status (in progress, or completed once the final is in). Each
 * step is an idempotent overwrite, so retrying after a failure is safe.
 */
export async function recordResult(args: {
  tournamentId: string
  matchId: string
  winnerId: string
  sets: readonly SetScore[]
  forfeit: boolean
  writes: TournamentResultWrites
}): Promise<void> {
  const { tournamentId, matchId, winnerId, sets, forfeit, writes } = args
  await ok(supabase.from('tournament_sets').delete().eq('match_id', matchId))
  if (sets.length > 0) {
    await ok(supabase.from('tournament_sets').insert(sets.map(s => ({
      match_id: matchId, set_number: s.set_number, team_a_score: s.team_a_score, team_b_score: s.team_b_score,
      completed_at: new Date().toISOString(),
    }))))
  }
  await mustAffect(
    supabase.from('tournament_matches').update({ winner_id: winnerId, status: forfeit ? 'forfeit' : 'completed' })
      .eq('id', matchId).select('id'),
    'The result',
  )
  await Promise.all(writes.advances.map(a => mustAffect(
    supabase.from('tournament_matches').update({ [a.column]: a.teamId }).eq('id', a.matchId).select('id'),
    'Moving the winner on',
  )))
  // Double elimination: the grand-final reset is added when the losers-bracket champion
  // wins the grand final, and removed again if that result is corrected.
  if (writes.reset?.removeId) {
    await ok(supabase.from('tournament_matches').delete().eq('id', writes.reset.removeId).eq('tournament_id', tournamentId))
  }
  if (writes.reset?.add) {
    await ok(supabase.from('tournament_matches').insert({
      tournament_id: tournamentId, stage: 'bracket', is_losers_bracket: false, ...writes.reset.add,
    }))
  }
  if (writes.divisionPodiums?.length) await completeTournamentDivisions(tournamentId, writes.divisionPodiums)
  else if (writes.podium?.first) await completeTournament(tournamentId, writes.podium)
  else if (writes.nextStatus) await setTournamentStatus(tournamentId, writes.nextStatus)
}

/**
 * Finish the tournament: status completed and trophies for the podium's rosters,
 * in one transaction (complete_tournament). Calling it again after a corrected
 * final rewrites the trophies. Before that RPC exists, only the status is set.
 */
export async function completeTournament(tournamentId: string, podium: Podium): Promise<void> {
  await completeWith(tournamentId, podiumEntries(podium, null))
}

/** One podium per division (#623): every entry names its division, so each trophy does too. */
export async function completeTournamentDivisions(tournamentId: string, podiums: readonly DivisionPodium[]): Promise<void> {
  await completeWith(tournamentId, podiums.flatMap(d => (d.podium ? podiumEntries(d.podium, d.division.id) : [])))
}

function podiumEntries(podium: Podium, divisionId: string | null) {
  const div = divisionId ? { division_id: divisionId } : {}
  return [
    ...(podium.first ? [{ team_id: podium.first, place: 1, ...div }] : []),
    ...(podium.second ? [{ team_id: podium.second, place: 2, ...div }] : []),
    ...podium.thirds.map(team_id => ({ team_id, place: 3, ...div })),
  ]
}

async function completeWith(tournamentId: string, entries: { team_id: string; place: number; division_id?: string }[]): Promise<void> {
  const { error } = await supabase.rpc('complete_tournament', { p_tournament_id: tournamentId, p_podium: entries })
  if (!error) return
  if (!isMissingSchema(error)) throw error
  await setTournamentStatus(tournamentId, 'completed')
}

const TROPHY_COLUMNS = 'id, tournament_id, place, tournament_title, tournament_date, team_name, division_name'

/** A player's trophies, newest tournament first. Empty (not an error) before the trophies table exists. */
export async function fetchUserTrophies(userId: string): Promise<UserTrophy[]> {
  const { data, error } = await supabase.from('tournament_trophies').select(TROPHY_COLUMNS)
    .eq('user_id', userId).order('tournament_date', { ascending: false })
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return []
    throw error
  }
  // TEMPORARY cast: division_name isn't in types/database.ts until it is regenerated from live after merge (#623).
  return (data ?? []) as unknown as UserTrophy[]
}

export async function setTournamentStatus(id: string, status: TournamentStatus): Promise<void> {
  await mustAffect(supabase.from('tournaments').update({ status }).eq('id', id).select('id'), 'The tournament status')
}

/** Save organizer seeds (1 = strongest; null clears). One update per changed team, in parallel. */
export async function saveSeeds(seeds: readonly { teamId: string; seed: number | null }[]): Promise<void> {
  await Promise.all(seeds.map(s => mustAffect(
    supabase.from('tournament_teams').update({ seed: s.seed }).eq('id', s.teamId).select('id'),
    'Saving seeds',
  )))
}

export async function saveMatch(args: { matchId: string; scheduledAt: string; court: string; teamAId: string | null; teamBId: string | null }): Promise<void> {
  await mustAffect(
    supabase.from('tournament_matches')
      .update({ scheduled_at: args.scheduledAt, court: args.court, team_a_id: args.teamAId, team_b_id: args.teamBId })
      .eq('id', args.matchId).select('id'),
    'The match',
  )
}

export async function addPrize(args: { tournamentId: string; placeLabel: string; description: string; amount: string; displayOrder: number }): Promise<void> {
  await ok(supabase.from('tournament_prizes').insert({
    tournament_id: args.tournamentId,
    place_label: args.placeLabel,
    description: args.description,
    amount: args.amount || null,
    display_order: args.displayOrder,
  }))
}

export async function deletePrize(prizeId: string): Promise<void> {
  await mustAffect(supabase.from('tournament_prizes').delete().eq('id', prizeId).select('id'), 'Removing the prize')
}

// ─── Discussion ───────────────────────────────────────────────────────────────

export async function insertComment(args: {
  tournamentId: string; userId: string; body: string
  isAnnouncement: boolean; mentions: string[]; parentId: string | null
}): Promise<void> {
  const row: TablesInsert<'tournament_comments'> = {
    tournament_id: args.tournamentId,
    user_id: args.userId,
    body: args.body,
    is_announcement: args.isAnnouncement,
    mentions: args.mentions,
    parent_id: args.parentId,
  }
  await ok(supabase.from('tournament_comments').insert(row))
}

export async function editComment(commentId: string, body: string): Promise<void> {
  await mustAffect(
    supabase.from('tournament_comments').update({ body, edited_at: new Date().toISOString() }).eq('id', commentId).select('id'),
    'Your edit',
  )
}

export async function deleteComment(commentId: string): Promise<void> {
  await mustAffect(
    supabase.from('tournament_comments').update({ deleted_at: new Date().toISOString() }).eq('id', commentId).select('id'),
    'Deleting the comment',
  )
}
