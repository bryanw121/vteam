/**
 * The tournament page's select lists (explicit columns, no select('*')). Strings only, so the
 * integration suite can send them to the real server (e2e/integration/tournaments.int.spec.ts).
 */
export const TOURNAMENT_BASE_COLUMNS =
  'id, club_id, created_by, title, description, location, skill_levels, start_date, registration_deadline, status, format, bracket_type, max_teams, min_roster_size, max_roster_size, teams_advance_per_pool, has_refs, price, venmo_handle, schedule_published, match_duration_minutes, break_duration_minutes, num_courts, schedule_generated_at, published_at, cancelled_at, created_at'

/** With how teams form (#282): solo sign-up, team size and the organizer's pins. */
export const TOURNAMENT_COLUMNS = `${TOURNAMENT_BASE_COLUMNS}, team_mode, team_size, team_pins`

export const RULES_BASE_COLUMNS =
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

export const COMMENT_SELECT =
  'id, tournament_id, user_id, body, parent_id, mentions, is_announcement, edited_at, deleted_at, created_at, profiles!tournament_comments_user_id_fkey(id, username, first_name, last_name, avatar_url, selected_border)'

export const MATCH_COLUMNS =
  'id, tournament_id, pool_id, stage, round, match_number, team_a_id, team_b_id, court, scheduled_at, status, winner_id, bracket_round_name, is_losers_bracket, ref_team_id, division_id, tournament_sets(set_number, team_a_score, team_b_score)'

export const DIVISION_COLUMNS = 'id, name, display_order, bracket_type, third_place_match'

export const POOL_SELECT = 'id, name, display_order, tournament_pool_teams(team_id)'
