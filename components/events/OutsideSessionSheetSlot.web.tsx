import { lazyChunk } from '../LazyChunk'

/**
 * The outside session sheet in its own chunk on web (#724), like the Send to sheet: Events is in
 * every first visit's scripts, and most visits never open a session. It loads on the first one.
 */
export const OutsideSessionSheetSlot = lazyChunk(() => import('./OutsideSessionSheet'), null)
