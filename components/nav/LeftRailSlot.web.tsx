import { View } from 'react-native'
import { lazyChunk } from '../LazyChunk'

/**
 * The desktop left rail in its own chunk: it is only drawn at BREAKPOINTS.leftRail and up, so
 * phones and the first-load budget don't pay for it. An empty rail of the same width holds its
 * place while it loads, so the page doesn't shift.
 */
export const LeftRailSlot = lazyChunk(() => import('./LeftRail'), <View style={{ width: 300, flexShrink: 0 }} />)
