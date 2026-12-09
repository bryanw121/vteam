import { useCallback, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { invalidate } from '../../lib/query'
import { toast } from '../../lib/toast'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { useSession } from '../../contexts/session'
import { conversationsKey } from '../useConversations'
import { newMessageId } from '../../utils/chatUtils'
import { sentText } from '../../utils/sendGame'
import type { SendFace } from '../../types'

type SendArgs = {
  eventId: string
  /** The game's line and link: what older builds and previews show instead of the card. */
  text: string
  note: string
  to: readonly SendFace[]
}

async function conversationFor(face: SendFace): Promise<string> {
  if (face.conversationId) return face.conversationId
  const { data, error } = await supabase.rpc('find_or_create_dm', { other_user_id: face.userId! })
  if (error) throw error
  if (!data) throw new Error('find_or_create_dm returned no conversation')
  return String(data)
}

/**
 * Send a game to vteam people (Dec 8 2026): into each picked chat, a message carrying the game,
 * then the note as its own message, like a reel and the line under it. A person without a chat
 * yet gets a new DM. Each chat is sent on its own, so one failure doesn't stop the rest; the toast
 * says who got it and who didn't.
 */
export function useSendGame() {
  const { userId } = useSession()
  const [sending, setSending] = useState(false)

  const send = useCallback(async ({ eventId, text, note, to }: SendArgs): Promise<boolean> => {
    if (!userId || to.length === 0 || sending) return false
    setSending(true)
    const sent: string[] = []
    const failed: SendFace[] = []
    const trimmed = note.trim()
    try {
      await Promise.all(to.map(async face => {
        try {
          const conversationId = await conversationFor(face)
          const { error } = await supabase.from('messages').insert({
            id: newMessageId(),
            conversation_id: conversationId,
            sender_id: userId,
            content: text,
            event_id: eventId,
          })
          if (error) throw error
          if (trimmed) {
            const res = await supabase.from('messages').insert({ id: newMessageId(), conversation_id: conversationId, sender_id: userId, content: trimmed })
            if (res.error) throw res.error
          }
          sent.push(face.name)
        } catch (e) {
          console.error('[useSendGame]', e instanceof Error ? e.message : e)
          failed.push(face)
        }
      }))
    } finally {
      setSending(false)
      invalidate(conversationsKey(userId))
    }
    track(ANALYTICS_EVENTS.gameSent, {
      targets: to.length,
      failed: failed.length,
      note: !!trimmed,
      new_dms: to.filter(f => !f.conversationId).length,
    })
    if (failed.length === 0) {
      toast.show({ message: sentText(sent), variant: 'success' })
      return true
    }
    toast.show({
      title: sent.length ? sentText(sent) : "Couldn't send",
      message: `Not sent to ${failed.map(f => f.name).join(', ')}.`,
      variant: 'error',
      action: { label: 'Retry', onPress: () => { void send({ eventId, text, note, to: failed }) } },
    })
    return false
  }, [userId, sending])

  return { send, sending }
}
