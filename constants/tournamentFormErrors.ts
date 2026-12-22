// What the tournament form says at a field that stops Next or a save (utils/tournamentDraft).
// Their own file, not beside the shared form words: a module two screens' chunks import moves into the first load.

export const TOURNAMENT_FORM_ERRORS = {
  title: 'Give it a name.',
  startDate: 'Pick a day.',
  startTime: 'Pick a start time.',
  past: 'That time has passed. Pick a later one.',
  deadline: 'Close sign-up before it starts.',
  roster: "The minimum can't be more than the maximum.",
  teamSize: 'Teams need 2 to 9 players.',
} as const

/** The tournament form's own words (Dec 22 2026, two steps). */
export const TOURNAMENT_FORM_WORDS = {
  name: 'Name',
  when: 'When',
  pickDay: 'Pick a day',
  pickTime: 'Start time',
  teams: 'Teams',
  captains: 'Captains bring teams',
  solo: 'I make them',
  howMany: 'How many',
  each: 'Players each',
  most: 'Most on a team',
  soloNote: 'Players sign up alone. You shuffle them into teams when sign-up closes.',
  fee: 'Entry fee',
  who: 'Who can see it',
  everyone: 'Everyone',
  myClub: 'My club only',
  myClubs: 'My clubs only',
  next: 'Next',
  saveDraft: 'Save draft',
  publish: 'Publish',
  closes: 'Sign-up closes',
  noDeadline: 'No set deadline',
  nightBefore: 'The night before',
  levels: 'Levels',
  allLevels: 'All levels',
  refs: 'Teams take turns reffing',
  note: 'Note to players',
  format: 'Format',
  scoring: 'Scoring',
  own: 'Set my own',
  done: 'Done',
} as const
