// What the game form says at a field that stops it from saving (utils/hostForm).
// Their own file, not beside the shared form words: a module two screens' chunks import moves into the first load.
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

/** The game form's own words (Dec 22 2026). */
export const HOST_FORM_COPY = {
  where: 'Where',
  search: 'Search',
  when: 'When',
  otherDay: 'Pick another day',
  time: 'Start time',
  length: 'Length',
  surface: 'Surface',
  players: 'Players',
  noLimit: 'No limit',
  price: 'Price',
  free: 'Free',
  paid: 'Paid',
  name: 'Name',
  preview: 'What players see',
  postAgain: 'Post again',
} as const
