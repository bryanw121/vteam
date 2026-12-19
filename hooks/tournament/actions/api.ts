import { supabase } from '../../../lib/supabase'
import { isMissingSchema, ok, type Result } from '../api'
import type {
  DivisionPodium, GeneratedSchedule, Podium, SetScore, TablesInsert, TimedBracketMatch,
  Tournament, TournamentResultWrites, TournamentStatus,
} from '../../../types'

/**
 * Every write the tournament page makes. Each THROWS on a Supabase `{ error }` so useMutation sees
 * the failure. Only the page imports this, so it stays in the page's own chunk.
 */

/**
 * For update/delete: RLS turns a forbidden write into "0 rows, no error". Ask for
 * the touched ids and treat an empty answer as a failure so the user is told.
 */
async function mustAffect(call: PromiseLike<Result<{ id: string }[] | null>>, what = 'That change'): Promise<void> {
  const rows = await ok(call)
  if (!rows || rows.length === 0) throw new Error(`${what} was not saved. You may not have permission, or it no longer exists.`)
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
