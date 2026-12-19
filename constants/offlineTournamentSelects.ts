import {
  COMMENT_SELECT, DIVISION_COLUMNS, MATCH_COLUMNS, POOL_SELECT, PRIZE_COLUMNS, RULES_COLUMNS, TEAMS_WITH_ROSTER_SELECT, TOURNAMENT_COLUMNS,
} from './tournamentSelects'

/** What the device's copy of the viewer's tournaments reads (#556, hooks/tournament/offline/api). */
export const DATED_TOURNAMENT_SELECT = 'id, start_date, status'
export const MY_TEAM_TOURNAMENTS_SELECT = `tournament_teams!inner(tournaments!inner(${DATED_TOURNAMENT_SELECT}))`
/** The whole page in one request. The server answers it only if every embed is unambiguous: the integration suite sends it. */
export const WHOLE_TOURNAMENT_SELECT = `
  ${TOURNAMENT_COLUMNS},
  tournament_rules(${RULES_COLUMNS}, phase_rules),
  tournament_prizes(${PRIZE_COLUMNS}),
  tournament_teams(${TEAMS_WITH_ROSTER_SELECT}),
  tournament_matches(${MATCH_COLUMNS}),
  tournament_pools(${POOL_SELECT}),
  tournament_divisions(${DIVISION_COLUMNS}),
  tournament_comments(${COMMENT_SELECT})
`
