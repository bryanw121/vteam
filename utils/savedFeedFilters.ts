/**
 * Saved Events filters (#557), pure: what one brings back, its default name, and the list's rules.
 * A saved filter brings back every field of the feed's view except the day (FEED_VIEW_PARAMS);
 * `__tests__/savedFeedFilters.test.ts` fails when the feed gains a filter a saved one doesn't keep.
 */
import { SURFACE_LABELS } from '../constants/events'
import { cleanHostKey } from './feedHosts'
import { DISTANCE_CHOICES } from '../constants/feedRegions'
import { FEED_FILTER_COPY } from '../constants/copy'
import type { DistanceUnit, FeedDistance } from '../types/feedRegion'
import type { FeedFilter, FeedHostChoice, FeedViewFilters, SavedFeedFilter, SurfaceFilter } from '../types'

export const MAX_SAVED_FILTERS = 10

/** Each field a saved filter keeps → its `?param` on Events (utils/urlViews VIEW.feed). */
export const FEED_VIEW_PARAMS: Record<keyof FeedViewFilters, string> = { type: 'type', surface: 'surface', hosts: 'club', within: 'within' }

/** VIEW.feed params a saved filter deliberately leaves out. */
export const NOT_SAVED_PARAMS = ['day', 'session', 'program'] as const

const TYPES: readonly FeedFilter[] = ['all', 'open_play', 'tournament']
const SURFACES: readonly SurfaceFilter[] = ['any', 'indoor', 'sand', 'grass']
const TYPE_NAMES: Record<FeedFilter, string> = { all: '', open_play: 'Open play', tournament: 'Tournaments' }

export const EMPTY_FEED_VIEW: FeedViewFilters = { type: 'all', surface: 'any', hosts: [], within: 'any' }
const DISTANCES: readonly FeedDistance[] = ['any', ...DISTANCE_CHOICES]

/** Anything narrowed (a saved filter of nothing would be every game). */
export function hasFilters(f: FeedViewFilters): boolean {
  return f.type !== 'all' || f.surface !== 'any' || f.hosts.length > 0 || f.within !== 'any'
}

/** Same filters, hosts in any order. */
export function sameFilters(a: FeedViewFilters, b: FeedViewFilters): boolean {
  return a.type === b.type && a.surface === b.surface && a.within === b.within && a.hosts.length === b.hosts.length && a.hosts.every(h => b.hosts.includes(h))
}

/** Only a filter naming a club or a vteam host can notify (outside organizers have no vteam games). */
export function canNotify(f: FeedViewFilters): boolean {
  return f.hosts.some(h => h.startsWith('c:') || h.startsWith('h:'))
}

/** "ATX Sand Social · Sand", from what is picked; the player can change it. */
export function defaultFilterName(f: FeedViewFilters, choices: readonly FeedHostChoice[], unit: DistanceUnit = 'mi'): string {
  const names = f.hosts.map(k => choices.find(c => c.key === k)?.label).filter((n): n is string => !!n)
  const who = names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ')
  const parts = [who, f.surface !== 'any' ? SURFACE_LABELS[f.surface] : '', TYPE_NAMES[f.type], f.within !== 'any' ? FEED_FILTER_COPY.distanceChip(f.within, unit) : ''].filter(Boolean)
  return (parts.join(' · ') || 'My filter').slice(0, 40)
}

/** Stored JSON → saved filters; anything malformed drops out. */
export function parseSavedFilters(raw: unknown): SavedFeedFilter[] {
  if (!Array.isArray(raw)) return []
  const out: SavedFeedFilter[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    const f = (r.filters ?? {}) as Record<string, unknown>
    if (typeof r.id !== 'string' || typeof r.name !== 'string' || !r.name.trim()) continue
    out.push({
      id: r.id,
      name: r.name.trim().slice(0, 40),
      notify: r.notify === true,
      filters: {
        type: TYPES.includes(f.type as FeedFilter) ? (f.type as FeedFilter) : 'all',
        surface: SURFACES.includes(f.surface as SurfaceFilter) ? (f.surface as SurfaceFilter) : 'any',
        hosts: Array.isArray(f.hosts) ? f.hosts.map(cleanHostKey).filter((k): k is string => !!k) : [],
        within: DISTANCES.includes(f.within as FeedDistance) ? (f.within as FeedDistance) : 'any',
      },
    })
    if (out.length >= MAX_SAVED_FILTERS) break
  }
  return out
}

/** Add one (replacing a saved filter with the same filters), newest last, at most 10. */
export function withSavedFilter(list: readonly SavedFeedFilter[], next: SavedFeedFilter): SavedFeedFilter[] {
  const rest = list.filter(s => s.id !== next.id && !sameFilters(s.filters, next.filters))
  return [...rest, next].slice(-MAX_SAVED_FILTERS)
}

export function withoutSavedFilter(list: readonly SavedFeedFilter[], id: string): SavedFeedFilter[] {
  return list.filter(s => s.id !== id)
}

export function updateSavedFilter(list: readonly SavedFeedFilter[], id: string, patch: Partial<Pick<SavedFeedFilter, 'name' | 'notify'>>): SavedFeedFilter[] {
  return list.map(s => (s.id === id ? { ...s, ...patch, name: (patch.name ?? s.name).trim().slice(0, 40) || s.name } : s))
}

/** The saved filter now on screen, if any. */
export function activeSaved(list: readonly SavedFeedFilter[], current: FeedViewFilters): SavedFeedFilter | null {
  if (!hasFilters(current)) return null
  return list.find(s => sameFilters(s.filters, current)) ?? null
}

/** A short id for a new saved filter. */
export function newSavedFilterId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}
