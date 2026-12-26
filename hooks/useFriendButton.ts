import { ANALYTICS_EVENTS } from '../constants/analytics'
import { BEST_FRIEND_LIMIT, FRIEND_COPY, GENERIC_ERROR_MESSAGE } from '../constants'
import { useSession } from '../contexts/session'
import { track } from '../lib/analytics'
import { profileDisplayName } from '../utils'
import { friendErrorMessage, friendStatusOf } from '../utils/friends'
import { useRequireSignIn } from './useRequireSignIn'
import { useFriendActions, useFriends } from './useFriends'
import type { FriendAction, FriendButtonModel, FriendButtonOptions, ProfileBrief } from '../types'

/**
 * One friend button's state and actions (refactor 11/12 part 3d): what `FriendButton` used to
 * work out and send itself. Each button calls it once (the screen hands it to the button as
 * `useFriendButton`), so every Played with row keeps its own pending request, as before.
 * `null` on my own profile. Results go to `onMessage`; a sent request is counted with `from`.
 */
export function useFriendButton(
  userId: string,
  profile: ProfileBrief | null | undefined,
  { from = 'profile', onMessage }: FriendButtonOptions = {},
): FriendButtonModel | null {
  const { userId: me, isGuest } = useSession()
  const requireSignIn = useRequireSignIn()
  const { data, hasData } = useFriends()
  const { run, isPending } = useFriendActions()

  if (me === userId) return null

  const status = friendStatusOf(data, userId)
  const friend = data.friends.find(f => f.friend_id === userId)
  const incoming = data.incoming.find(r => r.requester_id === userId)
  const name = profile ? profileDisplayName(profile) : 'Friend'
  const bestFriendCount = data.friends.filter(f => f.is_best_friend).length

  async function act(action: FriendAction, success?: string) {
    const error = await run(action)
    if (!error && action.kind === 'send') track(ANALYTICS_EVENTS.friendRequestSent, { from })
    if (error) onMessage?.(friendErrorMessage(error) ?? GENERIC_ERROR_MESSAGE, 'error')
    else if (success) onMessage?.(success, 'success')
  }

  return {
    isGuest,
    hasData,
    status,
    hasIncoming: !!incoming,
    isBestFriend: !!friend?.is_best_friend,
    bestFriendCount,
    name,
    isPending,
    signIn: () => { requireSignIn() },
    send: () => void act({ kind: 'send', userId, profile }, 'Friend request sent'),
    cancel: () => void act({ kind: 'cancel', userId }),
    accept: () => { if (incoming) void act({ kind: 'respond', requestId: incoming.id, accept: true }, FRIEND_COPY.nowFriends(name)) },
    decline: () => { if (incoming) void act({ kind: 'respond', requestId: incoming.id, accept: false }) },
    remove: () => void act({ kind: 'remove', userId }),
    // At the limit, say so before asking the server, the same on every screen (#792).
    setBest: best => {
      if (best && !friend?.is_best_friend && bestFriendCount >= BEST_FRIEND_LIMIT) onMessage?.(FRIEND_COPY.bestFriendLimit, 'info')
      else void act({ kind: 'best', userId, best })
    },
  }
}
