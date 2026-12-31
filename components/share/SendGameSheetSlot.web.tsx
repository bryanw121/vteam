import { lazyChunk } from '../LazyChunk'

/**
 * The Send to sheet in its own chunk on web. The game page's header is shared by more than one
 * lazy screen, so anything it imports lands in `__common`, which every visit downloads; this keeps
 * the sheet out of the first-load scripts (the startup budget, #193). It mounts on the first Share.
 */
export const SendGameSheetSlot = lazyChunk(() => import('./SendGameSheetChunk'), null)
