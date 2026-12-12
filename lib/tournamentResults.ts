import type {
  BracketPlan, DivisionPodium, Podium, SetScore, SetScoreDraft, TiebreakerKey, Tournament, TournamentDivisionRow, TournamentMatchRow,
  TournamentPoolWithTeams, TournamentResultWrites, TournamentStatus, MyTournamentGame, MyTournamentResult,
} from '../types'
import {
  advanceFrom, bracketComplete, bracketPodium, keyedRows, planFromRows, resetChange, rowKey, slotColumn,
} from './tournamentBracket'
import { computeStandings, DEFAULT_TIEBREAKERS, standingsPodium } from './tournamentStandings'

/**
 * Pure glue between stored tournament rows and the engine: what recording a
 * result has to write, who won from set scores, the podium, pool tables. No I/O.
 */

const done = (m: Pick<TournamentMatchRow, 'status' | 'winner_id'>) => !!m.winner_id && (m.status === 'completed' || m.status === 'forfeit')

export const usesBracket = (format: Tournament['format']) => format === 'bracket' || format === 'pool_bracket'

/** Parse the result sheet's set rows. Blank rows are skipped; a row with one blank side or a tie is an error. */
export function parseSets(drafts: readonly SetScoreDraft[]): { sets: SetScore[]; error: string | null } {
  const sets: SetScore[] = []
  for (const [i, d] of drafts.entries()) {
    const a = d.a.trim()
    const b = d.b.trim()
    if (!a && !b) continue
    if (!/^\d{1,3}$/.test(a) || !/^\d{1,3}$/.test(b)) return { sets: [], error: `Set ${i + 1}: enter both scores as whole numbers.` }
    if (Number(a) === Number(b)) return { sets: [], error: `Set ${i + 1} can't end in a tie.` }
    sets.push({ set_number: sets.length + 1, team_a_score: Number(a), team_b_score: Number(b) })
  }
  return { sets, error: null }
}

/** 'a' / 'b' when one side won more sets, else null. */
export function winnerFromSets(sets: readonly SetScore[]): 'a' | 'b' | null {
  const a = sets.filter(s => s.team_a_score > s.team_b_score).length
  const b = sets.filter(s => s.team_b_score > s.team_a_score).length
  return a > b ? 'a' : b > a ? 'b' : null
}

function bracketRows(matches: readonly TournamentMatchRow[]) {
  return matches.filter(m => m.stage === 'bracket')
}

export function bracketPlanFor(matches: readonly TournamentMatchRow[], tournament: Pick<Tournament, 'bracket_type'>): BracketPlan | null {
  return planFromRows(bracketRows(matches), tournament.bracket_type ?? 'single')
}

/**
 * A division's own matches (#623): pool play (shared by every division) and its bracket. Each
 * division's bracket is a bracket of its own, so its plan, advances and podium never mix with another's.
 */
export function divisionMatches(matches: readonly TournamentMatchRow[], divisionId: string | null): TournamentMatchRow[] {
  return matches.filter(m => m.stage !== 'bracket' || (m.division_id ?? null) === divisionId)
}

/** The tournament as a division plays it: the division's bracket type when it sets one. */
function asDivision<T extends Pick<Tournament, 'bracket_type'>>(tournament: T, d: Pick<TournamentDivisionRow, 'bracket_type'>): T {
  return { ...tournament, bracket_type: (d.bracket_type as Tournament['bracket_type']) ?? tournament.bracket_type }
}

/**
 * One podium per division, in display order (#623, Bryan's Dec 7 revision); a division whose bracket
 * isn't decided yet has `podium: null`. Empty when the tournament has no divisions.
 */
export function podiumsByDivision(
  matches: readonly TournamentMatchRow[],
  divisions: readonly TournamentDivisionRow[],
  tournament: Pick<Tournament, 'format' | 'bracket_type'>,
): DivisionPodium[] {
  return [...divisions]
    .sort((a, b) => a.display_order - b.display_order)
    .map(d => {
      const rows = bracketRows(matches).filter(m => m.division_id === d.id)
      const t = asDivision(tournament, d)
      const plan = rows.length > 0 ? planFromRows(rows, t.bracket_type ?? 'single') : null
      const podium = plan && bracketComplete(plan, keyedRows(rows, plan)) ? bracketPodium(plan, keyedRows(rows, plan)) : null
      return { division: { id: d.id, name: d.name }, podium }
    })
}

/** Every match that decides the result is in: the bracket's final (+ third place), or every match for round robins. */
export function isTournamentDecided(matches: readonly TournamentMatchRow[], tournament: Pick<Tournament, 'format' | 'bracket_type'>): boolean {
  if (usesBracket(tournament.format)) {
    const plan = bracketPlanFor(matches, tournament)
    return !!plan && bracketComplete(plan, keyedRows(bracketRows(matches), plan))
  }
  return matches.length > 0 && matches.every(done)
}

/**
 * The writes recording `winnerId` for `match` causes: bracket slots the winner
 * (and loser) move into, and the tournament status change (in progress on the
 * first result, completed once the deciding matches are all in). `blocked` is
 * set when a later match the result feeds has already been played with a
 * different team, since changing it would rewrite history.
 */
export function resultWrites(args: {
  match: TournamentMatchRow
  winnerId: string
  matches: readonly TournamentMatchRow[]
  tournament: Pick<Tournament, 'format' | 'bracket_type' | 'status'>
  /** Registered teams (round-robin podiums rank these). */
  teamIds?: readonly string[]
  tiebreakers?: readonly TiebreakerKey[]
  /** The tournament's divisions (#623): a bracket result moves teams within its own division's bracket. */
  divisions?: readonly TournamentDivisionRow[]
}): TournamentResultWrites {
  const { match, winnerId, tournament } = args
  const divisions = args.divisions ?? []
  const division = divisions.length > 0 && match.stage === 'bracket' ? divisions.find(d => d.id === match.division_id) ?? null : null
  // With divisions, a bracket game only sees its own division's bracket.
  const matches = division ? divisionMatches(args.matches, division.id) : args.matches
  const planTournament = division ? asDivision(tournament, division) : tournament
  if (winnerId !== match.team_a_id && winnerId !== match.team_b_id) {
    return { advances: [], nextStatus: null, podium: null, blocked: 'Pick one of the two teams as the winner.' }
  }
  const loserId = winnerId === match.team_a_id ? match.team_b_id : match.team_a_id
  const advances: TournamentResultWrites['advances'] = []
  let reset: TournamentResultWrites['reset']

  if (match.stage === 'bracket') {
    const plan = bracketPlanFor(matches, planTournament)
    if (plan) {
      const rows = bracketRows(matches)
      const byKey = keyedRows(rows, plan)
      if (rowKey(match, plan) === 'GF') {
        const change = resetChange(plan, byKey, match, winnerId)
        if (change.blocked) return { advances: [], nextStatus: null, podium: null, blocked: change.blocked }
        if (change.add || change.removeId) reset = { add: change.add, removeId: change.removeId }
      }
      for (const adv of advanceFrom(plan, new Set(byKey.keys()), rowKey(match, plan), winnerId, loserId)) {
        const target = byKey.get(adv.key)
        if (!target) continue
        const column = slotColumn(adv.slot)
        if (done(target) && target[column] !== adv.teamId) {
          return { advances: [], nextStatus: null, podium: null, blocked: `${target.bracket_round_name ?? 'The next match'} has already been played. Change that result first.` }
        }
        advances.push({ matchId: target.id, column, teamId: adv.teamId })
      }
    }
  }

  // Status after this result, on a copy of the matches with it (and its advances) applied.
  let after = args.matches.map(m => {
    let row = m.id === match.id ? { ...m, winner_id: winnerId, status: 'completed' as const } : m
    for (const a of advances) if (a.matchId === m.id) row = { ...row, [a.column]: a.teamId }
    return row
  })
  if (reset?.removeId) after = after.filter(m => m.id !== reset?.removeId)
  if (reset?.add) {
    after = [...after, {
      ...match, ...reset.add, id: 'grand-final-reset', is_losers_bracket: false,
      winner_id: null, status: 'scheduled', scheduled_at: null, court: null, ref_team_id: null,
    }]
  }
  // With divisions the tournament is decided once every division's bracket is.
  const divisionPodiums = divisions.length > 0 ? podiumsByDivision(after, divisions, tournament) : null
  const decided = tournament.status !== 'cancelled' && (divisionPodiums
    ? divisionPodiums.every(d => !!d.podium?.first)
    : isTournamentDecided(after, tournament))
  let nextStatus: TournamentStatus | null = null
  if (decided && tournament.status !== 'completed') nextStatus = 'completed'
  else if (!decided && (tournament.status === 'published' || tournament.status === 'draft')) nextStatus = 'in_progress'
  // Whenever the result stands decided (also when a final is corrected after
  // completion) the podium goes along, so trophies are (re)written to match.
  const podium = decided && !divisionPodiums ? tournamentPodium(after, tournament, args.teamIds ?? [], args.tiebreakers) : null
  return {
    advances, nextStatus, podium, blocked: null,
    ...(decided && divisionPodiums ? { divisionPodiums } : {}),
    ...(reset ? { reset } : {}),
  }
}

/** Pool tables, in pool order; teams in each pool keep their pool order for full ties. */
export function poolTables(
  pools: readonly TournamentPoolWithTeams[],
  matches: readonly TournamentMatchRow[],
  tiebreakers: readonly TiebreakerKey[] = DEFAULT_TIEBREAKERS,
) {
  return [...pools]
    .sort((a, b) => a.display_order - b.display_order)
    .map(p => ({
      poolKey: p.id,
      name: p.name,
      rows: computeStandings(p.team_ids, matches.filter(m => m.pool_id === p.id), tiebreakers),
    }))
}

/** The final podium once the tournament is decided, else null. */
export function tournamentPodium(
  matches: readonly TournamentMatchRow[],
  tournament: Pick<Tournament, 'format' | 'bracket_type'>,
  teamIds: readonly string[],
  tiebreakers: readonly TiebreakerKey[] = DEFAULT_TIEBREAKERS,
): Podium | null {
  if (!isTournamentDecided(matches, tournament)) return null
  if (usesBracket(tournament.format)) {
    const plan = bracketPlanFor(matches, tournament)
    return plan ? bracketPodium(plan, keyedRows(bracketRows(matches), plan)) : null
  }
  return standingsPodium(computeStandings(teamIds, matches, tiebreakers))
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`

/**
 * The viewer's team's tournament (#623): place from the podium, record, sets and points from the
 * played games, and its pool finish. Pure; the same rows Results and the standings draw, so the
 * numbers always agree.
 */
export function myTournamentResult(
  teamId: string,
  matches: readonly TournamentMatchRow[],
  podium: Podium | null,
  pools: readonly { poolKey: string; name: string; rows: readonly { teamId: string }[] }[],
  placeLabels: readonly [string, string, string],
): MyTournamentResult {
  let wins = 0, losses = 0, setsWon = 0, setsLost = 0, pointDiff = 0
  const games: MyTournamentGame[] = []
  const mine = matches.filter(m => (m.team_a_id === teamId || m.team_b_id === teamId) && (m.winner_id || m.sets.length > 0))
  for (const m of mine) {
    const isA = m.team_a_id === teamId
    for (const s of m.sets) {
      const us = isA ? s.team_a_score : s.team_b_score
      const them = isA ? s.team_b_score : s.team_a_score
      pointDiff += us - them
      if (us > them) setsWon++
      else if (them > us) setsLost++
    }
    const won = m.winner_id ? m.winner_id === teamId : null
    if (won === true) wins++
    if (won === false) losses++
    const pool = m.pool_id ? pools.find(p => p.poolKey === m.pool_id)?.name : null
    games.push({
      id: m.id,
      won,
      opponentId: isA ? m.team_b_id : m.team_a_id,
      stage: m.stage === 'bracket' ? (m.bracket_round_name ?? 'Bracket') : (pool ?? 'Pool play'),
      score: m.sets.map(s => (isA ? `${s.team_a_score}-${s.team_b_score}` : `${s.team_b_score}-${s.team_a_score}`)).join(', '),
    })
  }
  games.sort((x, y) => {
    const a = matches.find(m => m.id === x.id)!
    const b = matches.find(m => m.id === y.id)!
    return (b.scheduled_at ?? '').localeCompare(a.scheduled_at ?? '') || (b.round ?? 0) - (a.round ?? 0) || (b.match_number ?? 0) - (a.match_number ?? 0)
  })
  const placeIndex = !podium ? null : podium.first === teamId ? 0 : podium.second === teamId ? 1 : podium.thirds.includes(teamId) ? 2 : null
  let poolFinish: string | null = null
  for (const p of pools) {
    const i = p.rows.findIndex(r => r.teamId === teamId)
    if (i >= 0) { poolFinish = `${ordinal(i + 1)} · ${p.name}`; break }
  }
  return { place: placeIndex === null ? null : placeLabels[placeIndex], placeIndex, wins, losses, setsWon, setsLost, pointDiff, poolFinish, games }
}

/** The podium of the division `teamId` placed in (#623), for the Your team card; null if it didn't place. */
export function podiumWithTeam(podiums: readonly DivisionPodium[], teamId: string): Podium | null {
  return podiums.find(d => d.podium && (d.podium.first === teamId || d.podium.second === teamId || d.podium.thirds.includes(teamId)))?.podium ?? null
}

/** Division podiums to draw: decided ones only, the viewer's division first (#623). */
export function podiumsToShow(podiums: readonly DivisionPodium[], myTeamId: string | null): DivisionPodium[] {
  const decided = podiums.filter(d => !!d.podium?.first)
  const mine = myTeamId ? decided.filter(d => podiumWithTeam([d], myTeamId)) : []
  return [...mine, ...decided.filter(d => !mine.includes(d))]
}

/** The champion the Overview facts name: the tournament's, or the first division's (#623). */
export function championOf(podium: Podium | null, divisionPodiums: readonly DivisionPodium[] | undefined): string | null {
  return podium?.first ?? divisionPodiums?.find(d => d.podium?.first)?.podium?.first ?? null
}
