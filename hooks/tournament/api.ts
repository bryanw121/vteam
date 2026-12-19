import { supabase } from '../../lib/supabase'
import {
  TOURNAMENT_BASE_COLUMNS, TOURNAMENT_COLUMNS, RULES_BASE_COLUMNS, RULES_COLUMNS, PRIZE_COLUMNS,
  TEAM_COLUMNS, TEAMS_WITH_ROSTER_SELECT, COMMENT_SELECT, MATCH_COLUMNS, DIVISION_COLUMNS, POOL_SELECT,
} from '../../constants/tournamentSelects'
import { getQueryData, queryKey } from '../../lib/query'
import { DEFAULT_TIEBREAKERS } from '../../lib/tournamentStandings'
import { COMMENTS_PAGE, keepLoadedOlder, mergeComments, missingParentIds, pageFromNewestFirst } from '../../utils/commentPages'
import { searchMembers } from '../../lib/memberSearch'
import { publicTournamentView } from '../../utils/publicTournament'
import type {
  MyRegistration, PendingInvite, PublicTournamentPayload, PublicTournamentView, SetScore, Tournament,
  TournamentCommentWithAuthor, TournamentCommentsPage, TournamentCore, TournamentDivisionRow, TournamentInviteCandidate, TournamentJoinRequestWithRequester,
  TournamentMatchRow, TournamentPoolWithTeams, TournamentPrize, TournamentRules, TournamentTeam, TournamentTeamWithRoster,
  TournamentViewer, UserTrophy,
} from '../../types'

/**
 * What the tournament screens read; each THROWS on a Supabase `{ error }` so useQuery sees the
 * failure. The page's writes are in ./actions/api: Profile reads trophies from here, so this file
 * is in the web's first load, and the writes must not be.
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

// ─── Select lists (the rest: constants/tournamentSelects) ─────────────────────

const MY_MEMBERSHIP_SELECT = `team_id, tournament_teams!inner(${TEAM_COLUMNS})`

const INVITE_SELECT = 'id, tournament_id, team_id, inviter_id, invitee_id, status, created_at, tournament_teams!inner(name)'

const JOIN_REQUEST_SELECT =
  'id, tournament_id, team_id, requester_id, status, created_at, profiles!tournament_team_join_requests_requester_id_fkey(id, username, first_name, last_name, skill_level, position)'

// ─── Helpers ──────────────────────────────────────────────────────────────────

export type Result<T> = { data: T; error: { message: string } | null }

/** Await a PostgREST call; throw its error, otherwise hand back `data`. */
export async function ok<T>(call: PromiseLike<Result<T>>): Promise<T> {
  const { data, error } = await call
  if (error) throw error
  return data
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
export const isMissingSchema = (e: { code?: string } | null) => e?.code === '42703' || e?.code === 'PGRST202' || e?.code === 'PGRST204'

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
