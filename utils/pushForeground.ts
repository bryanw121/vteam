import type { PushData } from '../types'

/** Whether a push that arrives while vteam is open shows a banner: not for the chat on screen. */
export function foregroundPushShows(data: PushData | null | undefined, isOpen: (conversationId: string) => boolean): boolean {
  const id = data?.conversation_id
  return !(typeof id === 'string' && !data?.notification_id && isOpen(id))
}
