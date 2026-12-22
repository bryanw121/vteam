/**
 * The tournament creation wizard's rules (#325), pure so they can be tested:
 * defaults, what stops each step, and the rows a draft saves as. The screen
 * (`app/(app)/tournament/create.tsx`) and its step sections only draw them.
 */
import { DEFAULT_TIEBREAKERS } from '../lib/tournamentStandings'
import { phaseDiffers, phaseRulesArgs, phasesFor, rulesForPhase } from './tournamentPhases'

/** The wizard's list: the standard four, then sets won, so a host can move it up (a new tournament only reaches it when the others leave a tie). */
const DRAFT_TIEBREAKERS = [...DEFAULT_TIEBREAKERS, 'sets_won'] as const
import { cleanDate, parsePrice, priceTextProblem } from './index'
import { fromCityWall, toCityWall } from './cityTime'
import { TOURNAMENT_FORM_ERRORS } from '../constants/tournamentFormErrors'
import type {
  PhaseScoring, Tournament, TournamentDraft, TournamentFormCheck, TournamentFormProblem, TournamentFormat, TournamentFormatOption, TournamentPlayerOption, TournamentRules,
  TournamentSaveStatus, TournamentTeamWithRoster,
} from '../types'

export const TOURNAMENT_STEP_LABELS = ['The basics', 'How it plays'] as const
export const TOURNAMENT_TOTAL_STEPS = TOURNAMENT_STEP_LABELS.length

export const DEFAULT_TOURNAMENT_DRAFT: TournamentDraft = {
  title: '',
  clubIds: [],
  location: '',
  skillLevels: [],
  startDate: null,
  startTimeSet: false,
  registrationDeadline: null,
  description: '',
  format: 'pool_bracket',
  bracketType: 'single',
  teamsAdvancePerPool: 2,
  teamMode: 'captains',
  teamSize: 6,
  maxTeams: null,
  minRosterSize: 6,
  maxRosterSize: 10,
  hasRefs: false,
  priceText: '',
  venmoHandle: '',
  startingScore: 0,
  winningScore: 25,
  decidingSetScore: 15,
  winByMargin: 2,
  pointCap: null,
  setsToWin: 2,
  tiebreakers: [...DRAFT_TIEBREAKERS],
  thirdPlaceMatch: false,
  phaseRules: {},
}

/** A fresh draft, with its own tiebreaker list. */
export function newTournamentDraft(): TournamentDraft {
  return { ...DEFAULT_TOURNAMENT_DRAFT, clubIds: [], tiebreakers: [...DRAFT_TIEBREAKERS], phaseRules: {} }
}

export const TOURNAMENT_FORMAT_OPTIONS: readonly TournamentFormatOption[] = [
  { id: 'pool_bracket', label: 'Pools, then a bracket',    description: 'Everyone gets a few matches first' },
  { id: 'bracket',      label: 'Bracket only',             description: 'Lose and you’re out' },
  { id: 'pool_play',    label: 'Pools only',               description: 'No final' },
  { id: 'round_robin',  label: 'Everyone plays everyone',  description: 'Best for 6 teams or fewer' },
]

export function formatHasBracket(format: TournamentFormat): boolean {
  return format === 'pool_bracket' || format === 'bracket'
}

export function formatHasPools(format: TournamentFormat): boolean {
  return format === 'pool_bracket' || format === 'pool_play'
}

/** The instant a draft's date stands for: like the game form's, it is the city's wall clock (#527). */
const instant = (wall: Date) => fromCityWall(wall)
const sameDate = (a: Date | null, b: Date | null) => (a?.getTime() ?? null) === (b?.getTime() ?? null)

/**
 * Everything that stops Next or a save, by step and field. Dates are checked for a new
 * tournament, and in an edit only when the host changed them: one that has started, or was saved
 * with a late deadline, can still be edited.
 */
export function tournamentProblems(draft: TournamentDraft, check: TournamentFormCheck): TournamentFormProblem[] {
  const problems: TournamentFormProblem[] = []
  let late = false
  const add = (step: number, field: TournamentFormProblem['field'], message: string) => { problems.push({ step, field, message }) }
  const { startDate: start, registrationDeadline: deadline } = draft
  const saved = check.saved
  const startTouched = !saved || !sameDate(saved.startDate, start)
  const deadlineTouched = !saved || !sameDate(saved.registrationDeadline, deadline)

  if (!draft.title.trim()) add(0, 'title', TOURNAMENT_FORM_ERRORS.title)
  if (!start) add(0, 'startDate', TOURNAMENT_FORM_ERRORS.startDate)
  else if (!draft.startTimeSet) add(0, 'startTime', TOURNAMENT_FORM_ERRORS.startTime)
  // Correcting the date of a tournament that was played is still allowed.
  else if (!saved && instant(start).getTime() <= check.nowMs) add(0, 'startDate', TOURNAMENT_FORM_ERRORS.past)
  if (start && draft.startTimeSet && deadline && deadline > start && (startTouched || deadlineTouched)) late = true

  if (draft.teamMode === 'captains' && draft.minRosterSize > draft.maxRosterSize) add(0, 'roster', TOURNAMENT_FORM_ERRORS.roster)
  if (draft.teamMode === 'solo' && (draft.teamSize < 2 || draft.teamSize > 9)) add(0, 'teamSize', TOURNAMENT_FORM_ERRORS.teamSize)
  const badPrice = priceTextProblem(draft.priceText)
  if (badPrice) add(0, 'price', badPrice)
  if (late) add(1, 'registrationDeadline', TOURNAMENT_FORM_ERRORS.deadline)
  return problems
}

/** Scoring a tap away; anything else is "Set my own". One set is played to its own target, so both targets say it. */
export const SCORING_PRESETS: readonly { id: string; label: string; sub: string; rules: PhaseScoring }[] = [
  { id: 'to25', label: 'Best of 3, to 25', sub: 'Third set to 15', rules: { startingScore: 0, winningScore: 25, decidingSetScore: 15, winByMargin: 2, pointCap: null, setsToWin: 2 } },
  { id: 'one21', label: 'One set to 21', sub: 'Quick, for many teams', rules: { startingScore: 0, winningScore: 21, decidingSetScore: 21, winByMargin: 2, pointCap: null, setsToWin: 1 } },
  { id: 'to15', label: 'Best of 3, to 15', sub: 'Good for sand', rules: { startingScore: 0, winningScore: 15, decidingSetScore: 15, winByMargin: 2, pointCap: null, setsToWin: 2 } },
]

/** The preset these rules are, or null when the organizer set their own. */
export function presetOf(rules: PhaseScoring): string | null {
  return SCORING_PRESETS.find(p => (Object.keys(p.rules) as (keyof PhaseScoring)[]).every(k => p.rules[k] === rules[k]))?.id ?? null
}

/** "Best of 3, sets to 25" and "Third set to 15, win by 2": the scoring line of How it plays. */
export function scoringLine(s: PhaseScoring, changesLater: boolean): { title: string; sub: string } {
  const one = s.setsToWin === 1
  return {
    title: one ? `One set to ${s.winningScore}` : `Best of ${s.setsToWin * 2 - 1}, sets to ${s.winningScore}`,
    sub: [
      one ? null : `Last set to ${s.decidingSetScore}`,
      `win by ${s.winByMargin}`,
      s.pointCap ? `cap ${s.pointCap}` : null,
      s.startingScore ? `start at ${s.startingScore}` : null,
      changesLater ? 'later rounds differ' : null,
    ].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase()),
  }
}

/** "Pools, then a bracket" and what decides who goes on. */
export function formatLine(d: Pick<TournamentDraft, 'format' | 'bracketType' | 'teamsAdvancePerPool' | 'thirdPlaceMatch'>): { title: string; sub: string } {
  const out = d.bracketType === 'double' ? 'Two losses and you’re out' : 'One loss and you’re out'
  const third = formatHasBracket(d.format) && d.bracketType === 'single' && d.thirdPlaceMatch ? ', match for third' : ''
  const on = d.teamsAdvancePerPool === 0 ? 'Every team plays the bracket' : `Top ${d.teamsAdvancePerPool} in each pool go on`
  const title = TOURNAMENT_FORMAT_OPTIONS.find(o => o.id === d.format)?.label ?? ''
  return { title, sub: d.format === 'pool_bracket' ? on + third : formatHasBracket(d.format) ? out + third : d.format === 'pool_play' ? 'No final' : 'Every team meets every other' }
}

/** The evening before a start, a common time to close sign-up. */
export function nightBefore(start: Date): Date {
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1, 21, 0) // wall clock: the form's own value
}

/** A day picked for the start: it keeps the time already picked, or waits for one. */
export function withStartDay(draft: Pick<TournamentDraft, 'startDate' | 'startTimeSet'>, day: Date): Pick<TournamentDraft, 'startDate'> {
  const at = draft.startTimeSet && draft.startDate ? draft.startDate : null
  return { startDate: new Date(day.getFullYear(), day.getMonth(), day.getDate(), at?.getHours() ?? 0, at?.getMinutes() ?? 0) } // wall clock: the form's own value
}

/** Fewest players on a team, keeping how many more a roster may hold. */
export function withRoster(draft: Pick<TournamentDraft, 'minRosterSize' | 'maxRosterSize'>, min: number): Pick<TournamentDraft, 'minRosterSize' | 'maxRosterSize'> {
  return { minRosterSize: min, maxRosterSize: Math.min(20, min + (draft.maxRosterSize - draft.minRosterSize)) }
}

/** A copy with item `i` moved one step up (-1) or down (1). */
export function moveItem<T>(items: readonly T[], i: number, by: -1 | 1): T[] {
  const j = i + by
  if (j < 0 || j >= items.length) return [...items]
  const next = [...items]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/**
 * What `save_tournament(p_tournament, p_rules)` takes for a draft (#325): the
 * tournament's columns and its rules. The server sets `created_by` and
 * `published_at`, trims text and checks the club.
 */
export function saveTournamentArgs(draft: TournamentDraft, status: TournamentSaveStatus) {
  const bracket = formatHasBracket(draft.format)
  // Solo (#282): sign-ups are one-player entries, so there is no team cap, and a
  // drawn team holds the chosen size or one more (sign-ups rarely divide evenly).
  const solo = draft.teamMode === 'solo'
  const price = parsePrice(draft.priceText) ?? 0
  return {
    p_tournament: {
      club_id:                draft.clubIds[0] ?? null,
      club_ids:               draft.clubIds,
      title:                  draft.title.trim(),
      description:            draft.description.trim() || null,
      location:               draft.location.trim() || null,
      skill_levels:           draft.skillLevels,
      start_date:             draft.startDate ? cleanDate(instant(draft.startDate)) : null,
      registration_deadline:  draft.registrationDeadline ? cleanDate(instant(draft.registrationDeadline)) : null,
      status,
      format:                 draft.format,
      bracket_type:           bracket ? draft.bracketType : null,
      max_teams:              solo ? null : draft.maxTeams,
      min_roster_size:        solo ? Math.max(1, draft.teamSize - 1) : draft.minRosterSize,
      max_roster_size:        solo ? draft.teamSize + 1 : draft.maxRosterSize,
      teams_advance_per_pool: draft.teamsAdvancePerPool,
      has_refs:               draft.hasRefs,
      price,
      venmo_handle:           price > 0 ? (draft.venmoHandle.trim() || null) : null,
      team_mode:              draft.teamMode,
      team_size:              solo ? draft.teamSize : null,
    },
    p_rules: {
      starting_score:     draft.startingScore,
      winning_score:      draft.winningScore,
      deciding_set_score: draft.decidingSetScore,
      win_by_margin:      draft.winByMargin,
      point_cap:          draft.pointCap,
      sets_to_win:        draft.setsToWin,
      tiebreakers:        draft.tiebreakers,
      // Only a single-elimination bracket has a third-place match to play.
      third_place_match:  draft.thirdPlaceMatch && bracket && draft.bracketType === 'single',
      // Later phases' own scoring, only what differs from the above (#404).
      phase_rules:        phaseRulesArgs(draft),
    },
  }
}

/**
 * A saved tournament as a wizard draft, for editing it (#402). Phases with their own
 * rules come back as full scoring (the wizard's shape); the rest follow the base.
 */
export function draftFromTournament(t: Tournament, rules: TournamentRules | null, clubIds: readonly string[]): TournamentDraft {
  const base = newTournamentDraft()
  const solo = t.team_mode === 'solo'
  const draft: TournamentDraft = {
    ...base,
    title: t.title,
    clubIds: clubIds.length ? [...clubIds] : t.club_id ? [t.club_id] : [],
    location: t.location ?? '',
    skillLevels: (t.skill_levels ?? []) as TournamentDraft['skillLevels'],
    startDate: t.start_date ? toCityWall(new Date(t.start_date)) : null,
    startTimeSet: !!t.start_date,
    registrationDeadline: t.registration_deadline ? toCityWall(new Date(t.registration_deadline)) : null,
    description: t.description ?? '',
    format: t.format,
    bracketType: t.bracket_type ?? base.bracketType,
    teamsAdvancePerPool: t.teams_advance_per_pool ?? base.teamsAdvancePerPool,
    teamMode: solo ? 'solo' : 'captains',
    teamSize: solo && t.team_size ? t.team_size : base.teamSize,
    maxTeams: t.max_teams,
    minRosterSize: t.min_roster_size,
    maxRosterSize: t.max_roster_size,
    hasRefs: t.has_refs,
    priceText: Number(t.price ?? 0) > 0 ? Number(t.price).toFixed(2) : '',
    venmoHandle: t.venmo_handle ?? '',
  }
  if (!rules) return draft
  const withRules: TournamentDraft = {
    ...draft,
    startingScore: rules.starting_score,
    winningScore: rules.winning_score,
    decidingSetScore: rules.deciding_set_score,
    winByMargin: rules.win_by_margin,
    pointCap: rules.point_cap,
    setsToWin: rules.sets_to_win,
    tiebreakers: rules.tiebreakers?.length ? [...rules.tiebreakers] as TournamentDraft['tiebreakers'] : base.tiebreakers,
    thirdPlaceMatch: !!rules.third_place_match,
    phaseRules: {},
  }
  for (const tab of phasesFor(withRules.format, withRules.bracketType)) {
    if (tab.key !== 'base' && phaseDiffers(rules, tab.key)) withRules.phaseRules[tab.key] = rulesForPhase(rules, tab.key)
  }
  return withRules
}

/** What `update_tournament` takes (#402): the same columns and rules as a create, minus the status, plus who hosts next. */
export function updateTournamentArgs(id: string, draft: TournamentDraft, newHostId: string | null) {
  const { p_tournament, p_rules } = saveTournamentArgs(draft, 'draft')
  const { status: _status, ...tournament } = p_tournament
  return { p_id: id, p_tournament: tournament, p_rules, p_new_host: newHostId }
}

/** Everyone on a team or signed up solo, once each, not `excludeId` (the host), by name (#402). */
export function tournamentPlayers(teams: readonly TournamentTeamWithRoster[], excludeId: string | null): TournamentPlayerOption[] {
  const seen = new Map<string, string>()
  for (const team of teams) {
    for (const m of team.members ?? []) {
      if (!m.user_id || m.user_id === excludeId || seen.has(m.user_id)) continue
      const p = m.profiles
      const name = p ? ([p.first_name, p.last_name].filter(Boolean).join(' ') || p.username || 'Player') : 'Player'
      seen.set(m.user_id, name)
    }
    if (team.captain_user_id && team.captain_user_id !== excludeId && !seen.has(team.captain_user_id)) seen.set(team.captain_user_id, 'Captain')
  }
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
}

/** Owners and admins run a club; those clubs are listed first in the picker. */
export function isClubRunner(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin'
}

/** The picker's order: clubs the player runs, then the rest, each by name. */
export function sortTournamentClubs<T extends { name: string; role?: string | null }>(clubs: readonly T[]): T[] {
  return [...clubs].sort((a, b) => Number(isClubRunner(b.role)) - Number(isClubRunner(a.role)) || a.name.localeCompare(b.name))
}
