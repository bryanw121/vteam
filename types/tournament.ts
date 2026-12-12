/**
 * Types for the tournament engine (lib/tournamentSchedule, lib/tournamentBracket,
 * lib/tournamentStandings) and the Results tab. Re-exported from types/index.ts.
 */
import type { Tournament, TournamentBracketType, TournamentStatus } from './index'

// ─── Pools ────────────────────────────────────────────────────────────────────

/** A registered team as the generators see it. `seed` 1 = strongest; null = unseeded. */
export type SeededTeam = { id: string; seed: number | null }

export type PoolAssignInput = {
  teams: readonly SeededTeam[]
  numPools: number
  /** Injected for tests; shuffles unseeded teams. */
  random?: () => number
  /**
   * Pairs to keep apart (key from `pairKey(a, b)`), weighted. The assigner swaps
   * same-tier teams between pools while that lowers the total weight of pairs
   * that share a pool, so seeding balance and pool sizes never change.
   */
  avoid?: ReadonlyMap<string, number>
}

// ─── Round robin slot packing ────────────────────────────────────────────────

/** Who plays whom in one pool (or the whole field), as circle-method rounds. */
export type RoundRobinGroup = { poolKey: string | null; teamIds: readonly string[]; rounds: [string, string][][] }

/** A packed match: which time slot and court it got, and who referees it. */
export type PackedMatch = {
  poolKey: string | null
  /** Circle-method round it came from (1-based). */
  round: number
  teamA: string
  teamB: string
  /** 0-based time slot. */
  slot: number
  /** 0-based court within the slot. */
  court: number
  refTeamId: string | null
}

export type PackOptions = {
  numCourts: number
  /** Assign a referee team to every match when an idle team exists. */
  refs: boolean
  /** Guarantee a break: no team plays two slots in a row when it can be avoided. */
  rest?: boolean
}

// ─── Bracket ──────────────────────────────────────────────────────────────────

/** Where a bracket slot's team comes from. Seeds are 1-based. */
export type BracketSource =
  | { kind: 'seed'; seed: number }
  | { kind: 'winner'; node: string }
  | { kind: 'loser'; node: string }

export type BracketSlot = 'a' | 'b'
export type BracketLink = { node: string; slot: BracketSlot }

/**
 * One match position in the full (power-of-two) bracket. Keys: `W<round>-<n>`
 * (winners / single bracket), `L<round>-<n>` (losers bracket), `GF` (grand final,
 * double elimination), `TP` (third-place match, single elimination).
 */
export type BracketNode = {
  key: string
  side: 'W' | 'L' | 'GF' | 'TP'
  round: number
  match: number
  name: string
  sources: [BracketSource, BracketSource]
  winnerTo: BracketLink | null
  loserTo: BracketLink | null
}

export type BracketPlan = {
  type: TournamentBracketType
  /** Bracket size: the next power of two at or above the team count. */
  size: number
  /** Winners-bracket rounds: log2(size). */
  rounds: number
  thirdPlace: boolean
  nodes: Record<string, BracketNode>
}

/**
 * live: two real teams will meet. pass: only one team can arrive (a bye), so
 * it moves straight on and no match row exists. dead: nobody arrives.
 */
export type BracketNodeState = 'live' | 'pass' | 'dead'

/** A bracket match row to insert (live nodes only). Team ids are null until known. */
export type BracketMatchInsert = {
  key: string
  stage: 'bracket'
  round: number
  match_number: number
  is_losers_bracket: boolean
  bracket_round_name: string
  team_a_id: string | null
  team_b_id: string | null
  /** Earliest play order: every source match is in a lower wave. */
  wave: number
}

/** A slot assignment produced by recording a bracket result. */
export type BracketAdvance = { key: string; slot: BracketSlot; teamId: string }

export type Podium = { first: string | null; second: string | null; thirds: string[] }

// ─── Standings ────────────────────────────────────────────────────────────────

export type TiebreakerKey = 'head_to_head' | 'set_ratio' | 'sets_won' | 'point_diff' | 'points_for'

export type SetScore = { set_number: number; team_a_score: number; team_b_score: number }

/** The parts of a match standings need. */
export type StandingMatch = {
  team_a_id: string | null
  team_b_id: string | null
  winner_id: string | null
  status: string
  sets: readonly SetScore[]
}

export type StandingRow = {
  teamId: string
  played: number
  wins: number
  losses: number
  /** Tied matches (two-set pools split 1–1). Omitted where ties can't happen. */
  ties?: number
  setsWon: number
  setsLost: number
  pointsFor: number
  pointsAgainst: number
  /** 1-based; teams tied on every tiebreaker share a rank. */
  rank: number
  tied: boolean
}

// ─── Divisions ────────────────────────────────────────────────────────────────

/** One bracket and the pool finishes that feed it (1-based, inclusive): Gold takes 2nd–3rd. */
export type DivisionRule = { key: string; name: string; fromPlace: number; toPlace: number }

export type DivisionProblem =
  | { kind: 'none' }
  | { kind: 'unnamed'; key: string }
  | { kind: 'empty'; key: string }
  | { kind: 'overlap'; key: string; place: number }
  | { kind: 'gap'; place: number }
  | { kind: 'out_of_range'; key: string; place: number }

/** How big a division's bracket is once every pool has sent its teams. */
export type DivisionSize = { key: string; teams: number; bracketSize: number; byes: number }

/** A division's bracket seeds (best first) and each team's pool finish, for avoiding pool rematches. */
export type DivisionSeeding = { key: string; seeds: string[]; placeOf: Map<string, number> }

export type PoolStandings = { poolKey: string; name: string; rows: StandingRow[] }

/** One editable set row in the result sheet (strings while typing). */
export type SetScoreDraft = { a: string; b: string }

// ─── Results ──────────────────────────────────────────────────────────────────

/** A pool with its team ids (tournament_pools + tournament_pool_teams). */
export type TournamentPoolWithTeams = { id: string; name: string; display_order: number; team_ids: string[] }

/** Double elimination's grand-final reset after a grand-final result (lib/tournamentBracket `resetChange`). */
export type BracketResetChange = {
  /** The reset match to add (same two teams as the grand final). */
  add: { round: number; match_number: number; team_a_id: string | null; team_b_id: string | null; bracket_round_name: string } | null
  /** A reset no longer needed after a corrected grand final. */
  removeId: string | null
  blocked: string | null
}

/** What recording one result has to write (lib/tournamentResults `resultWrites`). */
export type TournamentResultWrites = {
  advances: { matchId: string; column: 'team_a_id' | 'team_b_id'; teamId: string }[]
  nextStatus: TournamentStatus | null
  /** The final podium whenever the tournament is decided after this result (trophies follow it), else null. */
  podium: Podium | null
  /** Why the result can't be recorded as is, or null. */
  blocked: string | null
  /** Double elimination: add the grand-final reset, or remove one a correction made unneeded. */
  reset?: Pick<BracketResetChange, 'add' | 'removeId'>
  /** With divisions (#623): every division's podium once all are decided (trophies follow them); `podium` stays null. */
  divisionPodiums?: DivisionPodium[]
}

/** A tournament division as the page reads it (#623). */
export type TournamentDivisionRow = {
  id: string
  name: string
  display_order: number
  bracket_type: string | null
  third_place_match: boolean | null
}

export type TournamentPodiumsProps = {
  podium: Podium | null
  divisionPodiums: DivisionPodium[]
  myTeamId: string | null
  teamName: (id: string | null) => string
}

/** One division's podium (#623); null until its bracket is decided. */
export type DivisionPodium = { division: { id: string; name: string }; podium: Podium | null }

/** A tournament row as the Tournaments list shows it. */
export type TournamentListItem = Pick<Tournament, 'id' | 'title' | 'location' | 'start_date' | 'status' | 'format' | 'club_id' | 'max_teams'> & {
  club_name: string | null
  team_count: number
}

/** A trophy on a player's profile (tournament_trophies). */
export type UserTrophy = {
  id: string
  tournament_id: string
  place: 1 | 2 | 3
  tournament_title: string
  tournament_date: string
  team_name: string
  /** The division it was won in (#623), e.g. "Gold"; null without divisions. */
  division_name?: string | null
}

// ─── Public read (guests, non-members, the embed widget) ─────────────────────

/** What `get_public_tournament(id)` answers: names, scores, courts and times only. */
export type PublicTournamentPayload = {
  id: string
  title: string
  status: string
  start_date: string
  location: string | null
  format: string
  bracket_type: string | null
  price: number | null
  registration_deadline: string | null
  max_teams: number | null
  description?: string | null
  skill_levels?: string[] | null
  min_roster_size?: number | null
  max_roster_size?: number | null
  teams_advance_per_pool?: number | null
  has_refs?: boolean | null
  schedule_published?: boolean | null
  club: { id: string; name: string } | null
  teams: { id: string; name: string; seed: number | null; players: { id: string; name: string; captain: boolean }[] }[]
  pools: { id: string; name: string; display_order?: number; team_ids: string[] }[]
  matches: {
    id: string; stage: string; round: number; match_number: number; bracket_round_name: string | null
    is_losers_bracket: boolean | null; pool_id: string | null; court: string | null; scheduled_at: string | null; status: string
    team_a_id: string | null; team_b_id: string | null; winner_id: string | null; ref_team_id: string | null
    sets: [number, number][]
  }[]
  built_at?: string
}

/** The public payload in the shapes the tournament page already draws. */
export type PublicTournamentView = {
  tournament: Tournament
  club: { id: string; name: string } | null
  teams: import('./index').TournamentTeamWithRoster[]
  pools: TournamentPoolWithTeams[]
  matches: import('./index').TournamentMatchRow[]
}
