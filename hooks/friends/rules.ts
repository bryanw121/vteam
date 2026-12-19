import type { FriendAction, FriendRequest, FriendRequestRow, FriendsData } from '../../types'

/**
 * Friends rules (#15; refactor 5/12): plain functions, no React or Supabase (layers, docs/agents/layout.md).
 * Status, sorting and copy are in utils/friends.
 */

/** Splits pending request rows into incoming and outgoing for `userId`. */
export function splitRequests(rows: FriendRequestRow[], userId: string): Pick<FriendsData, 'incoming' | 'outgoing'> {
  const incoming: FriendRequest[] = []
  const outgoing: FriendRequest[] = []
  for (const { requester, addressee, ...r } of rows) {
    if (r.addressee_id === userId) incoming.push({ ...r, other: requester })
    else if (r.requester_id === userId) outgoing.push({ ...r, other: addressee })
  }
  return { incoming, outgoing }
}

/** The optimistic version of `data` after `action` (the server result replaces it on refetch). */
export function applyFriendAction(data: FriendsData, action: FriendAction, me: string): FriendsData {
  const now = new Date().toISOString()
  switch (action.kind) {
    case 'send': {
      const incoming = data.incoming.find(r => r.requester_id === action.userId)
      // Asking someone who already asked me accepts their request.
      if (incoming) return applyFriendAction(data, { kind: 'respond', requestId: incoming.id, accept: true }, me)
      if (data.outgoing.some(r => r.addressee_id === action.userId) || data.friends.some(f => f.friend_id === action.userId)) return data
      return {
        ...data,
        outgoing: [...data.outgoing, { id: `pending-${action.userId}`, requester_id: me, addressee_id: action.userId, created_at: now, other: action.profile ?? null }],
      }
    }
    case 'cancel':
      return { ...data, outgoing: data.outgoing.filter(r => r.addressee_id !== action.userId) }
    case 'respond': {
      const req = data.incoming.find(r => r.id === action.requestId)
      const incoming = data.incoming.filter(r => r.id !== action.requestId)
      if (!req || !action.accept) return { ...data, incoming }
      return {
        ...data,
        incoming,
        friends: [...data.friends, { friend_id: req.requester_id, is_best_friend: false, created_at: now, profile: req.other }],
      }
    }
    case 'remove':
      return { ...data, friends: data.friends.filter(f => f.friend_id !== action.userId) }
    case 'best':
      return { ...data, friends: data.friends.map(f => (f.friend_id === action.userId ? { ...f, is_best_friend: action.best } : f)) }
  }
}
