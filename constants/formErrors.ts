// What a form says at a field that stops it from saving, in its own file so it loads with the forms.
import { MAX_SERIES_GAMES } from './events'

export const HOST_FORM_ERRORS = {
  title: 'Add a title.',
  place: 'Pick a place.',
  /** The name came from a template or Book a court, without where it is on the map. */
  placeAgain: 'Pick this place again from the list, so nearby players can find your game.',
  past: 'That time has passed. Pick a later one.',
  venmoPrice: 'Add a price, or choose Free.',
  product: 'Pick what players buy, or choose Free.',
  repeatEnd: 'Pick an end date after the first game.',
  repeatTooMany: `That's more than ${MAX_SERIES_GAMES} games. Pick an earlier end date.`,
} as const

export const TOURNAMENT_FORM_ERRORS = {
  title: 'Give it a name.',
  startDate: 'Pick a day.',
  past: 'That time has passed. Pick a later one.',
  deadline: 'Close sign-up before it starts.',
  roster: 'The minimum can\'t be more than the maximum.',
  teamSize: 'Teams need 2 to 9 players.',
} as const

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
