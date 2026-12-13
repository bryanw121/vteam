/**
 * What a player sees in the Events feed (#217 part 2): the loaded rows,
 * filtered by type, surface and region, grouped into local days, with hidden
 * items counted per day and kept out unless that day (or its month) is
 * revealed. Pure, so the rules run without mounting the screen.
 */
import { eventLocalDateKey, surfaceOf } from './index'
import { matchesHosts } from './feedHosts'
import type { EventWithDetails, FeedDaySection, FeedFilter, FeedSectionOptions } from '../types'
import { gameInFeedRegion } from './feedRegion'
import { kmToGame } from './distance'

export function matchesFeedType(event: EventWithDetails, filter: FeedFilter): boolean {
  if (filter === 'all') return true
  const tags = event.event_tags?.map(et => et.tags.name.toLowerCase()) ?? []
  if (filter === 'open_play') return tags.some(t => t.includes('open play') || t.includes('open-play'))
  if (filter === 'tournament') return tags.some(t => t.includes('tournament'))
  return true
}

/**
 * Hosted on vteam: a game or tournament made in vteam, not an outside session or
 * an outside league/tournament from Skelly. These lead each day in the feed and
 * carry the "Hosted on vteam" badge.
 */
export function isHostedOnVteam(event: EventWithDetails): boolean {
  return !event._external && !event._program
}

/** Feed order within a day (#423): VTeam games and outside events sorted together by start time. */
export function compareFeedItems(a: EventWithDetails, b: EventWithDetails): number {
  return a.event_date.localeCompare(b.event_date)
}

export function buildFeedSections(
  events: readonly EventWithDetails[],
  { filter, surface, hosts = [], isOwn, region, isHidden, revealed, near }: FeedSectionOptions,
): { sections: FeedDaySection[]; hiddenItemIds: Set<string> } {
  const filtered = events.filter(event => {
    // Outside sessions (Schelagg) only for the viewer's region: home city, else the pilot default.
    if (event._external && event._external.region !== region) return false
    // vteam games too, by their venue (Dec 5 2026); your own always show.
    if (!event._external && !event._program && !isOwn?.(event) && !gameInFeedRegion(event, region)) return false
    if (surface !== 'any' && surfaceOf(event) !== surface) return false
    if (!matchesHosts(event, hosts)) return false
    // Distance (#709): only games known to be farther drop out; one without coordinates stays.
    if (near) {
      const km = kmToGame(near.here, event)
      if (km != null && km > near.km) return false
    }
    return matchesFeedType(event, filter)
  })
  const grouped: Record<string, FeedDaySection> = {}
  const hiddenItemIds = new Set<string>()
  for (const event of [...filtered].sort(compareFeedItems)) {
    // Local date, so the section header matches the time shown on the event
    // card, and the calendar dot, which uses the same helper.
    const date = eventLocalDateKey(event.event_date)
    const section = grouped[date] ??= {
      date, data: [], hiddenCount: 0, revealed: revealed.has(date) || revealed.has(date.substring(0, 7)),
    }
    if (isHidden(event)) {
      section.hiddenCount += 1
      hiddenItemIds.add(event.id)
      if (!section.revealed) continue
    }
    section.data.push(event)
  }
  const sections = Object.values(grouped).sort((a, b) => a.date.localeCompare(b.date))
  return { sections, hiddenItemIds }
}

/** What the calendar dots count: the feed's visible items, without hidden ones (Dec 7 2026). */
export function dotEvents(sections: readonly FeedDaySection[], hiddenItemIds: ReadonlySet<string>): EventWithDetails[] {
  return sections.flatMap(s => s.data).filter(e => !hiddenItemIds.has(e.id))
}
