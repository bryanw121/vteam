import { nameColor } from './nameTile'

/**
 * The fill an outside game's time tile (or a tournament's date block) takes, picked from where it
 * is played: its venue, else its organizer (Dec 4 2026, Bryan: "color by venue"). The same venue
 * always gets the same colour, on sessions and tournaments alike, from the palette Clubs already
 * uses (`CLUB_TILE_COLORS`, white text on every one), so a feed of nothing but outside games still
 * has colour and players learn their usual spots by it. Any city works with no setup: a new venue
 * gets its colour from its name. Case and spacing don't change the colour.
 */
export function venueColor(venue: string | null | undefined, org?: string | null): string {
  const key = (venue?.trim() || org?.trim() || '').toLowerCase().replace(/\s+/g, ' ')
  return nameColor(key)
}
