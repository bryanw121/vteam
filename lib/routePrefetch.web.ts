import { preloadWhenIdle } from '../components/LazyChunk'

/**
 * Web: every route is its own lazy chunk, and opening a screen whose chunk isn't loaded yet
 * showed a blank page for ~300 ms before it drew (React reveals suspended content in 300 ms
 * steps): every game, club, profile, settings page and search, on every first open (Bryan,
 * Dec 3 2026). Fetch the screens a player opens from the tabs once the browser is idle, so
 * the tap draws at once. The chunks are small (a few KB each); a player who asked to save data
 * keeps loading them on demand.
 *
 * Every route under app/(app) is here or in NOT_PRELOADED in __tests__/routePrefetch.test.ts
 * with a reason; the stability flow's `nav` check fails on a blank frame after a tap.
 */
const ROUTES = (): Promise<unknown>[] => [
  import('../app/(app)/event/[id]'),
  import('../app/(app)/club/[id]'),
  import('../app/(app)/club/create'),
  import('../app/(app)/profile/[id]'),
  import('../app/(app)/chat/[id]'),
  import('../app/(app)/search'),
  import('../app/(app)/notifications'),
  import('../app/(app)/tournament/[id]'),
  import('../app/(app)/tournaments'),
  import('../app/(app)/leagues'),
  import('../app/(app)/find-a-team/[programId]'),
  import('../app/(app)/book'),
  import('../app/(app)/host'),
  import('../app/(app)/welcome'),
  import('../app/(app)/scores/[id]/index'),
  import('../app/(app)/(tabs)/profile/_layout'),
  import('../app/(app)/(tabs)/settings/_layout'),
  import('../app/(app)/(tabs)/settings/index'),
  import('../app/(app)/(tabs)/settings/account'),
  import('../app/(app)/(tabs)/settings/ad-free'),
  import('../app/(app)/(tabs)/settings/badges'),
  import('../app/(app)/(tabs)/settings/cheers'),
  import('../app/(app)/(tabs)/settings/delete-account'),
  import('../app/(app)/(tabs)/settings/display'),
  import('../app/(app)/(tabs)/settings/experimental'),
  import('../app/(app)/(tabs)/settings/feedback'),
  import('../app/(app)/(tabs)/settings/friends'),
  import('../app/(app)/(tabs)/settings/hidden'),
  import('../app/(app)/(tabs)/settings/history'),
  import('../app/(app)/(tabs)/settings/hosted'),
  import('../app/(app)/(tabs)/settings/notifications'),
  import('../app/(app)/(tabs)/settings/payments'),
  import('../app/(app)/(tabs)/settings/silenced'),
]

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
  preloadWhenIdle(() => Promise.allSettled(ROUTES()), 1500)
}
