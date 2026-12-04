import { preloadWhenIdle } from '../components/LazyChunk'

/**
 * Web: every route is its own lazy chunk, and opening a screen whose chunk isn't loaded yet
 * showed a blank page for ~300 ms before it drew (React reveals suspended content in 300 ms
 * steps): every game, club, profile, settings page and search, on every first open (Bryan,
 * Dec 3 2026). Fetch the screens a player opens from the tabs once the browser is idle, so
 * the tap draws at once. The chunks are small (a few KB each); a player who asked to save data
 * keeps loading them on demand.
 *
 * The list is lib/routeChunkList.ts (its own chunk). Every route under app/(app) is there or in
 * NOT_PRELOADED in __tests__/routePrefetch.test.ts with a reason; the stability flow's `nav` check fails on a blank frame after a tap.
 */

let started = false

function savingData(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return !!c?.saveData
}

/** Once per page: fetch the screens' chunks when the browser is idle after the first paint. */
export function preloadRouteChunks(): void {
  if (started || typeof window === 'undefined') return
  started = true
  if (savingData()) return
  preloadWhenIdle(() => import('./routeChunkList').then(m => m.loadRouteChunks()), 1500)
}
