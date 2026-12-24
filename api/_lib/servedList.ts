import { FEED_REGIONS } from '../../constants/feedRegions'
import { SERVED_LIST_ID } from '../../constants/seo'
import { regionTimeZone } from '../../utils/cityTime'
import { formatDate, formatTime } from '../../utils/dateFormat'
import { programDeadline, programPrice, programsForRegion, programWhen } from '../../utils/externalPrograms'
import { programPath } from '../../utils/outsideShare'
import { placeTown } from '../../utils/place'
import type { ExternalProgram, PlaceSessionRow } from '../../types'
import { escapeHtml as e } from '../event-page'

/**
 * The list a public page is about, as text in the HTML it is served with: `/tournaments`, `/leagues`
 * and a place. Until Dec 23 2026 every address answered with the same empty app under its own title,
 * and Google read them and listed none. The app draws the same rows, then removes this
 * (`lib/servedList.web.ts`). Only volleyball run outside vteam: never a player's name.
 */

/** Rows on one page: a page is for reading, not a copy of the table. */
export const SERVED_ROWS = 60

const line = (parts: (string | null | undefined)[]) => e(parts.filter(Boolean).join(' · '))
const list = (rows: string[]) => `<ul>${rows.map(r => `<li>${r}</li>`).join('')}</ul>`
const wrap = (title: string, body: string) => `<section id="${SERVED_LIST_ID}"><h1>${e(title)}</h1>${body}</section>`

/** Every covered city's tournaments or leagues, soonest first; '' when there are none. */
export function servedPrograms(rows: readonly ExternalProgram[], path: '/tournaments' | '/leagues', today: string): string {
  let left = SERVED_ROWS
  const cities = FEED_REGIONS.map(region => {
    const found = programsForRegion(rows, region.id, today)[path === '/leagues' ? 'leagues' : 'tournaments'].slice(0, left)
    left -= found.length
    if (!found.length) return ''
    return `<h2>${e(region.name)}</h2>${list(found.map(p => `<a href="${e(programPath(p))}">${e(p.title)}</a><br>${line([p.org, programWhen(p), p.venue, placeTown(p.venue, p.city), programPrice(p), programDeadline(p, today)])}`))}`
  }).join('')
  return cities && wrap(path === '/leagues' ? 'Volleyball leagues' : 'Volleyball tournaments', cities)
}

/** What's on at a place, soonest first; '' when nothing is. */
export function servedPlace(games: readonly PlaceSessionRow[], region: string): string {
  if (!games.length) return ''
  const timeZone = regionTimeZone(region)
  const when = (iso: string) => {
    const at = new Date(iso)
    return `${formatDate(at, { timeZone, weekday: 'short', month: 'short', day: 'numeric' })}, ${formatTime(at, { timeZone, hour: 'numeric', minute: '2-digit' })}`
  }
  const { venue, city } = games[0]
  return wrap(`Volleyball at ${[venue, placeTown(venue, city)].filter(Boolean).join(', ')}`,
    list(games.slice(0, SERVED_ROWS).map(g => line([g.title, when(g.starts_at), g.level, g.price]))))
}

/** Into the page, after the app's own root: its loading screen covers the window, so this never flashes. */
export function injectServedList(html: string, served: string): string {
  if (!served) return html
  const end = html.lastIndexOf('</body>')
  return end === -1 ? html : html.slice(0, end) + served + html.slice(end)
}
