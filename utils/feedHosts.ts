/**
 * The Events feed's Club or host filter (#557), pure. Each game has keys a player can filter on:
 * its club (`c:`), its vteam host (`h:`), or, for games run elsewhere, its venue or organizer
 * (`v:`, the same name the Hide menu uses). Picking several shows games matching any of them.
 */
import { profileDisplayName } from './index'
import type { EventWithDetails, FeedHostChoice, FeedHostKey, UrlCodec } from '../types'

export const MAX_FEED_HOSTS = 8

const venueKey = (name: string) => `v:${name.trim().toLowerCase()}`

/** Every key a game can be filtered by. */
export function hostKeysOf(event: EventWithDetails): FeedHostKey[] {
  if (event._external) return event._external.venue ? [venueKey(event._external.venue)] : []
  if (event._program) return event._program.org ? [venueKey(event._program.org)] : []
  const keys: FeedHostKey[] = []
  if (event.club_id) keys.push(`c:${event.club_id}`)
  if (event.created_by) keys.push(`h:${event.created_by}`)
  return keys
}

/** Whether a game is from one of the picked clubs or hosts (none picked: every game). */
export function matchesHosts(event: EventWithDetails, picked: readonly FeedHostKey[]): boolean {
  if (!picked.length) return true
  return hostKeysOf(event).some(k => picked.includes(k))
}

/** The display name for one key, from a game that has it. */
function labelFor(key: FeedHostKey, event: EventWithDetails): string | null {
  if (key.startsWith('c:')) return event.clubs?.name ?? null
  if (key.startsWith('h:')) return event.profiles ? profileDisplayName(event.profiles) : null
  return event._external?.venue ?? event._program?.org ?? null
}

/**
 * The row's chips: the player's clubs first (even with no game this month), then every club, host
 * and organizer with games in the loaded feed, most games first. A game in a club is listed under
 * its club, not also under its host.
 */
export function hostChoices(events: readonly EventWithDetails[], myClubs: readonly { id: string; name: string }[]): FeedHostChoice[] {
  const byKey = new Map<FeedHostKey, FeedHostChoice>()
  for (const c of myClubs) byKey.set(`c:${c.id}`, { key: `c:${c.id}`, label: c.name, games: 0, mine: true })
  for (const e of events) {
    const keys = hostKeysOf(e)
    const key = keys.find(k => k.startsWith('c:')) ?? keys[0]
    if (!key) continue
    const have = byKey.get(key)
    if (have) { have.games += 1; continue }
    const label = labelFor(key, e)
    if (label) byKey.set(key, { key, label, games: 1, mine: false })
  }
  return [...byKey.values()].sort((a, b) => Number(b.mine) - Number(a.mine) || b.games - a.games || a.label.localeCompare(b.label))
}

/** Choices whose name contains the search (case-insensitive); picked ones always stay. */
export function searchHostChoices(choices: readonly FeedHostChoice[], query: string, picked: readonly FeedHostKey[]): FeedHostChoice[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...choices]
  return choices.filter(c => picked.includes(c.key) || c.label.toLowerCase().includes(q))
}

const KEY_RE = /^(c|h):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$|^v:[^,]{1,80}$/i

/** A key as it can come back from a link or storage, else null. */
export function cleanHostKey(raw: unknown): FeedHostKey | null {
  if (typeof raw !== 'string') return null
  const v = raw.trim()
  return KEY_RE.test(v) ? (v.startsWith('v:') ? venueKey(v.slice(2)) : v.toLowerCase()) : null
}

/** `?club=c:<id>,v:volleyworld`: unknown values drop out, at most 8, none stays out of the URL. */
export const hostsCodec: UrlCodec<FeedHostKey[]> = {
  parse: raw => {
    const out: FeedHostKey[] = []
    for (const part of (raw ?? '').split(',')) {
      const key = cleanHostKey(decodeURIComponent(part))
      if (key && !out.includes(key)) out.push(key)
      if (out.length >= MAX_FEED_HOSTS) break
    }
    return out
  },
  format: v => (v.length ? v.slice(0, MAX_FEED_HOSTS).join(',') : undefined),
}

/** Tap a chip: add it, or take it off. */
export function toggleHost(picked: readonly FeedHostKey[], key: FeedHostKey): FeedHostKey[] {
  return picked.includes(key) ? picked.filter(k => k !== key) : [...picked, key].slice(-MAX_FEED_HOSTS)
}
