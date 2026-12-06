import type { ClubLayout } from '../utils/clubStyle'

/** Club colors (Dec 5 2026): the owner's editor on the club page. Its own file so it loads with the club page. */
export const CLUB_STYLE_COPY = {
  title: 'Club colors',
  yourColors: 'Your colors, in order',
  none: 'None yet. Your games keep the standard look until you pick one.',
  colorLabel: (n: number) => `Color ${n}`,
  removeLabel: (n: number) => `Remove color ${n}`,
  addLabel: 'Add this color',
  swapHint: 'Tap two colors to swap them. 1 is the main color.',
  swapNow: 'Now tap the color to swap it with.',
  fromPicture: 'Colors from your picture',
  finding: 'Finding your colors',
  noneInPicture: "Your picture doesn't have colors we can use. Pick from more colors.",
  addPicture: 'Add a club picture to use its colors, or pick from more colors.',
  more: 'More colors',
  layout: 'Layout',
  layouts: { solid: 'Solid', diagonal: 'Diagonal', stripes: 'Stripes', bands: 'Bands' } as Record<ClubLayout, string>,
  previewTitle: 'Thursday sand',
  previewNote: 'How your games look in the feed',
  save: 'Save colors',
  saved: 'Club colors saved',
  saveFailed: "Couldn't save the colors",
} as const
