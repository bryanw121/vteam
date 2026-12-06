import { lazyChunk } from './LazyChunk'
import { useSession } from '../contexts/session'

/**
 * The first-open notifications sheet in its own chunk on web, so it stays out of the
 * first-load scripts every visit downloads (the startup budget, #193). It shows nothing
 * until it has decided to ask, so there is nothing to draw while it loads.
 */
const LazySheet = lazyChunk(() => import('./PushAskSheet'), null)

/** Guests are never asked, so they never download it. */
export function PushAskSheetSlot() {
  const { userId } = useSession()
  return userId ? <LazySheet /> : null
}
