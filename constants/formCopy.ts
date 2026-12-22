// Words every form shares: the date field, and leaving with something filled in. In their own file so they load with the forms.

/** Leaving a form with something filled in. */
export const DISCARD_COPY = {
  game: 'Discard this game?',
  tournament: 'Discard this tournament?',
  changes: 'Discard your changes?',
  confirm: 'Discard',
  keep: 'Keep editing',
} as const

export const DATE_FIELD_COPY = {
  pickDate: 'Pick a date',
  date: 'Date',
  time: 'Time',
  clear: 'Clear',
  clearLabel: 'Clear the date',
} as const
