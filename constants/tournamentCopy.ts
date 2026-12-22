import { GENERIC_ERROR_MESSAGE } from './copy'
import { APP_NAME } from './copy'

/** Tournament screen copy and labels. Shared copy lives in constants/copy.ts. */

/** Shown when a write fails and the server gave no usable message. */
export const TOURNAMENT_GENERIC_ERROR = GENERIC_ERROR_MESSAGE

export const TOURNAMENT_ERROR_TITLE = {
  register: 'Registration failed',
  withdraw: 'Could not withdraw',
  invite: 'Could not send invite',
  acceptInvite: 'Could not accept invitation',
  declineInvite: 'Could not decline invitation',
  joinRequest: 'Could not send request',
  reviewRequest: 'Could not update request',
  team: 'Could not update team',
  movePlayer: 'Could not move player',
  schedule: 'Could not update schedule',
  match: 'Could not save match',
  result: 'Could not record the result',
  bracket: 'Could not create the bracket',
  publish: 'Could not publish',
  prize: 'Could not update prizes',
  comment: 'Could not update discussion',
  announcement: 'Could not post announcement',
} as const

export const FORMAT_LABELS: Record<string, string> = {
  pool_bracket: 'Pool Play + Bracket',
  bracket:      'Bracket Only',
  pool_play:    'Pool Play Only',
  round_robin:  'Full Round Robin',
}

export const TOURNAMENT_TABS = ['Overview', 'Teams', 'Schedule', 'Results', 'Discussion'] as const

/** Choices offered by the schedule generator form. */
export const SCHEDULE_OPTIONS = {
  courts: [1, 2, 3, 4, 6],
  matchDuration: [30, 45, 60, 75, 90],
  breakDuration: [0, 5, 10, 15, 20],
  gamesPerTeam: [null, 2, 3, 4, 5],
  teamsPerPool: [null, 3, 4, 5, 6],
} as const

/** Tie-break labels for standings (in the order they apply). */
export const TIEBREAKER_LABELS = {
  head_to_head: 'Head-to-head',
  set_ratio: 'Share of sets won',
  sets_won: 'Sets won',
  point_diff: 'Point difference',
  points_for: 'Points scored',
} as const

export const PODIUM_LABELS = ['Champion', 'Runner-up', 'Third place'] as const

/** Tournament wizard (#325): the club list couldn't load. */
export const TOURNAMENT_CLUBS_ERROR = "Couldn't load your clubs."

/** The read-only tournament page for guests and players outside the club (#282). */
export function publicViewCopy(clubName: string | null, isGuest: boolean): { body: string; action: string; discussion: string } {
  const club = clubName ?? 'the club'
  return isGuest
    ? { body: `You're viewing this as a guest. Sign in to register a team.`, action: 'Sign in', discussion: `Sign in and join ${club} to read and post in the discussion.` }
    : { body: `Members of ${club} can register and chat.`, action: 'View club', discussion: `Join ${club} to read and post in the discussion.` }
}

/** Basics step, clubs (#401): what linking a club does. */
export const TOURNAMENT_CLUBS_OPEN_HINT = `No club needed. Leave these off and anyone on ${APP_NAME} can find it.`
export const TOURNAMENT_CLUBS_LINKED_HINT = 'Only members of the clubs you pick can see it.'
/** Edit (#402): what Save does. */
export const tournamentSaveLabel = (players: number) =>
  players === 0 ? 'Save changes' : `Save and tell ${players} ${players === 1 ? 'player' : 'players'}`
export const TOURNAMENT_EDIT_NOTE = 'Everyone signed up gets a message saying what changed.'
export const tournamentSavedMessage = (told: number) =>
  told === 0 ? 'Changes saved.' : `Changes saved. We told ${told} ${told === 1 ? 'player' : 'players'}.`

/** The tournament page's status, in the cover chip (#623, sentence case like every label). */
export const TOURNAMENT_STATUS_COPY: Record<string, string> = {
  draft: 'Draft',
  published: 'Sign-ups open',
  registration_closed: 'Sign-ups closed',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

/** The wizard's own title (#708), in the host form's style. */
export const TOURNAMENT_FORM_COPY = {
  createTitle: 'New tournament.',
  editTitle: 'Edit tournament.',
} as const

/** With no signal (#556); the words shared with games are SERVER_DOWN_COPY's. */
export const TOURNAMENT_OFFLINE_COPY = {
  notSavedTitle: "This tournament isn't saved on this device",
  notSavedBody: "Tournaments you've signed up for or host are saved for you. This one will load when you're back online.",
  seeSaved: 'See your tournaments',
  scoresLater: (age: string) => `Saved ${age}. Newer scores and times come in by themselves when you're back online.`,
} as const
