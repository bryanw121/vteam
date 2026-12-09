import { useCallback, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { invalidate, useQuery } from '../../lib/query'
import { applySelf, selfStatusOf, writeSelf } from '../../lib/attendance'
import { chatGameKey } from './chatGameKey'
import { STALE } from '../../constants/cache'
import { EVENT_JUST_FILLED_BODY, EVENT_JUST_FILLED_TITLE } from '../../constants'
import { toast } from '../../lib/toast'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { useSession } from '../../contexts/session'
import { eventKeys } from '../event/keys'
import { FEED_PREFIX } from '../feed/state'
import type { ChatGameEvent } from '../../types'

import { CHAT_GAME_SELECT } from '../../constants/selects'

export type ChatGameRow = Omit<ChatGameEvent, 'attending' | 'my_status'> & { event_attendees_attending: { count: number }[] | null }

/** The card's game from a read of `CHAT_GAME_SELECT` and the viewer's row (shared with the messages read, #643). */
export function chatGameFromRow(row: ChatGameRow, myStatus: string | null | undefined): ChatGameEvent {
  const { event_attendees_attending, ...rest } = row
  return {
    ...rest,
    attending: Number(event_attendees_attending?.[0]?.count ?? 0),
    my_status: myStatus === 'attending' || myStatus === 'waitlisted' || myStatus === 'requested' ? myStatus : null,
  }
}

export { chatGameKey }

async function fetchChatGame(eventId: string, userId: string | null): Promise<ChatGameEvent | null> {
  const [game, mine] = await Promise.all([
    supabase.from('events').select(CHAT_GAME_SELECT).eq('id', eventId).maybeSingle(),
    userId
      ? supabase.from('event_attendees').select('status').eq('event_id', eventId).eq('user_id', userId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  if (game.error) throw game.error
  if (!game.data) return null
  return chatGameFromRow(game.data as unknown as ChatGameRow, (mine.data as { status?: string } | null)?.status)
}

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
