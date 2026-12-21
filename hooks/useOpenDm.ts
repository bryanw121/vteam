import { useCallback } from 'react'
import { useRouter } from 'expo-router'
import { getQueryData, useMutation } from '../lib/query'
import { NETWORK_ERROR_MESSAGE } from '../constants/copy'
import { useSession } from '../contexts/session'
import { chatAlert } from '../utils/chatUtils'
import { routes } from '../utils/routes'
import { useRequireSignIn } from './useRequireSignIn'
import { findOrCreateDm, postMessage } from './chat/api'
import { conversationsKey } from './useConversations'
import type { ConversationRow } from '../types'

/**
 * The one definition of "message this person": find or create the DM, then open
 * it (`openDm`), or post one message into it without opening it (`sendDm`). Shared by the event page (Message host, the People-tab roster menu), other
 * players' profiles and the Chat tab's new-message search. Guests go to sign-in
 * first; a failure is reported instead of silently doing nothing. `onOpen` replaces how the chat
 * opens (the chat list on wide web swaps it into the middle).
 */
export function useOpenDm(onOpen?: (conversationId: string) => void) {
  const router = useRouter()
  const { userId } = useSession()
  const requireSignIn = useRequireSignIn()

  const dm = useMutation(
    findOrCreateDm,
    {
      // A brand-new DM isn't in the chat list yet; an existing one needs no refetch.
      invalidates: (_otherUserId, convId) => {
        if (!userId) return []
        const key = conversationsKey(userId)
        const known = getQueryData<ConversationRow[]>(key)?.some(c => c.conversation_id === convId)
        return known ? [] : [key]
      },
      onSuccess: convId => (onOpen ? onOpen(convId) : router.push(routes.conversation(convId))),
      onError: () => chatAlert("Couldn't open chat", NETWORK_ERROR_MESSAGE),
    },
  )

  // Send one message without opening the chat (the leave sheet's note to the host, #171).
  // The caller reports a failure; nothing is shown from here.
  const send = useMutation(
    async ({ otherUserId, text }: { otherUserId: string; text: string }) => {
      if (!userId) throw new Error('Sign in to continue.')
      const convId = await findOrCreateDm(otherUserId)
      await postMessage({ conversation_id: convId, sender_id: userId, content: text })
      return convId
    },
    { invalidates: () => (userId ? [conversationsKey(userId)] : []) },
  )

  const mutate = dm.mutate
  const openDm = useCallback(async (otherUserId: string) => {
    if (!requireSignIn()) return
    if (otherUserId === userId) return
    await mutate(otherUserId)
  }, [requireSignIn, userId, mutate])

  const sendMutate = send.mutate
  /** Resolves true once the message is saved. Never navigates. */
  const sendDm = useCallback(async (otherUserId: string, text: string): Promise<boolean> => {
    if (!userId || otherUserId === userId || !text.trim()) return false
    return (await sendMutate({ otherUserId, text })) !== undefined
  }, [userId, sendMutate])

  return { openDm, opening: dm.isPending, sendDm, sending: send.isPending }
}
