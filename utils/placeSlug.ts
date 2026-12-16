// Apart from utils/place.ts: the session sheet needs only this, in every first visit's scripts (#724).

/** Spaces and punctuation, ASCII and typographic; letters of any language stay. */
const SEPARATORS = /[\s!-/:-@[-`{-~‐-‧·]+/g

/** "The Crossover" → "crossover", "Volleyworld (Pflugerville)" → "volleyworld-pflugerville". */
export function placeSlug(name: string | null | undefined): string {
  return (name ?? '').normalize('NFC').toLowerCase().replace(SEPARATORS, '-').replace(/^-+|-+$/g, '').replace(/^the-(?=.)/, '')
}
