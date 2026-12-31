import { SendGameSheet } from './SendGameSheet'
import { useSendGameSheet } from '../../hooks/chat/useSendGameSheet'
import type { SendGameSheetSlotProps } from '../../types'

/**
 * The Send to sheet with its view-model wired in (refactor 11/12 part 3i). It is the sheet's
 * chunk entry (SendGameSheetSlot): on web it loads in its own chunk on the first Share, so the
 * hook and the chats, search and sending it reads stay out of `__common` (the startup budget,
 * #193). The game page's header can't hand the hook in: anything it imports lands in `__common`.
 */
export function SendGameSheetChunk(props: SendGameSheetSlotProps) {
  return <SendGameSheet {...props} useSendGameSheet={useSendGameSheet} />
}

export default SendGameSheetChunk
