import { useCallback, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { invalidate, queryKey, useQuery } from '../../lib/query'
import { STALE } from '../../constants/cache'
import { EVENT_JUST_FILLED_BODY, EVENT_JUST_FILLED_TITLE } from '../../constants'
import { toast } from '../../lib/toast'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { useSession } from '../../contexts/session'
import { eventKeys } from '../event/keys'
import { FEED_PREFIX } from '../feed/state'
import type { ChatGameEvent } from '../../types'

const CHAT_GAME_SELECT =
  'id, title, event_date, duration_minutes, location, surface, max_attendees, price, requires_approval, cancelled_at, created_by, event_attendees_attending(count)'

type Row = Omit<ChatGameEvent, 'attending' | 'my_status'> & { event_attendees_attending: { count: number }[] | null }

/** Under the game's own key, so any change to the game (a join on its page, an edit) refreshes the card. */
export function chatGameKey(eventId: string, userId: string | null): string {
  return queryKey('event', eventId, 'chat-card', userId ?? 'guest')
}

async function fetchChatGame(eventId: string, userId: string | null): Promise<ChatGameEvent | null> {
  const [game, mine] = await Promise.all([
    supabase.from('events').select(CHAT_GAME_SELECT).eq('id', eventId).maybeSingle(),
    userId
      ? supabase.from('event_attendees').select('status').eq('event_id', eventId).eq('user_id', userId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  if (game.error) throw game.error
  if (!game.data) return null
  const row = game.data as unknown as Row
  const status = (mine.data as { status?: string } | null)?.status
  return {
    ...row,
    attending: Number(row.event_attendees_attending?.[0]?.count ?? 0),
    my_status: status === 'attending' || status === 'waitlisted' || status === 'requested' ? status : null,
  }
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
      const { data, error } = await supabase
        .from('event_attendees')
        .insert({ event_id: eventId, user_id: userId })
        .select('status')
        .single()
      if (error) throw error
      track(ANALYTICS_EVENTS.chatGameJoined, { status: (data as { status?: string } | null)?.status ?? 'attending' })
      if ((data as { status?: string } | null)?.status === 'waitlisted') {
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
