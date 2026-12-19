import { useCallback, useState } from 'react'
import { invalidate, useQuery } from '../../lib/query'
import { applySelf, selfStatusOf } from '../../lib/attendance'
import { writeSelf } from '../event/api'
import { chatGameKey } from './chatGameKey'
import { STALE } from '../../constants/cache'
import { EVENT_JUST_FILLED_BODY, EVENT_JUST_FILLED_TITLE } from '../../constants'
import { toast } from '../../lib/toast'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { useSession } from '../../contexts/session'
import { eventKeys } from '../event/keys'
import { FEED_PREFIX } from '../feed/state'
import { fetchChatGame } from './room/api'

export { chatGameKey }

/**
 * One game sent in chat: the card's facts and the viewer's place in it. Cached per game, so the
 * same game sent twice in a chat reads once. `join` signs the viewer up from the card (free, open
 * games with room only: the card sends everything else to the game page).
 */
export function useChatGame(eventId: string) {
  const { userId } = useSession()
  const key = chatGameKey(eventId, userId)
  const query = useQuery(key, () => fetchChatGame(eventId, userId), { staleMs: STALE.detail })
  const [joining, setJoining] = useState(false)

  const join = useCallback(async () => {
    if (!userId || joining) return
    setJoining(true)
    try {
      const status = selfStatusOf(await writeSelf(eventId, userId, 'join'))
      // Every place showing this game says so at once (#642), then the server's copy replaces it.
      applySelf(eventId, userId, status)
      track(ANALYTICS_EVENTS.chatGameJoined, { status: status ?? 'attending' })
      if (status === 'waitlisted') {
        toast.show({ title: EVENT_JUST_FILLED_TITLE, message: EVENT_JUST_FILLED_BODY, variant: 'warning' })
      }
      invalidate(eventKeys.root(eventId))
      invalidate(FEED_PREFIX)
    } catch (e) {
      toast.error("Couldn't join", e)
    } finally {
      setJoining(false)
    }
  }, [eventId, userId, joining])

  return { game: query.data ?? null, isLoading: query.isLoading, error: query.error, join, joining }
}
