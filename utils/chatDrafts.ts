import type { ChatDraft } from '../types'

/**
 * What was typed in each chat and not sent: the text, a picked picture and the message being
 * replied to. On desktop another chat takes the room's place, and the message used to go with it
 * (Dec 21 2026). In memory only: never saved to the device, and gone at sign-out
 * (`useCacheUserScope`).
 */
const drafts = new Map<string, ChatDraft>()

const EMPTY: ChatDraft = { text: '', imageUri: null, replyTo: null }

export function chatDraft(conversationId: string | undefined): ChatDraft {
  return (conversationId && drafts.get(conversationId)) || EMPTY
}

export function keepChatDraft(conversationId: string | undefined, draft: ChatDraft): void {
  if (!conversationId) return
  if (draft.text || draft.imageUri || draft.replyTo) drafts.set(conversationId, draft)
  else drafts.delete(conversationId)
}

export function clearChatDrafts(): void {
  drafts.clear()
}
