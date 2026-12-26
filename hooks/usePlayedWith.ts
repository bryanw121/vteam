import { queryKey, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import { toast } from '../lib/toast'
import { fetchPlayedWith } from './friends/api'
import { FRIENDS_PREFIX } from './useFriends'
import type { PlayedWithRow, ToastVariant } from '../types'

/**
 * People the viewer played with (#442): one finished game's players, or the last 90 days.
 * Under the friends prefix, so every friend action refreshes it. Guests make no request, and
 * neither does a screen that isn't showing the card yet (`enabled: false`). `onFriendMessage`
 * toasts what a row's Add friend did.
 */
export function usePlayedWith(eventId?: string, opts: { enabled?: boolean } = {}) {
  const { userId } = useSession()
  const enabled = opts.enabled ?? true
  const key = userId && enabled ? queryKey(FRIENDS_PREFIX, 'played', userId, eventId ?? 'recent') : null
  const query = useQuery<PlayedWithRow[]>(key, () => fetchPlayedWith(eventId), { staleMs: STALE.friends })
  const onFriendMessage = (message: string, variant: ToastVariant) => toast.show({ message, variant })
  return { ...query, rows: query.data ?? [], onFriendMessage }
}
