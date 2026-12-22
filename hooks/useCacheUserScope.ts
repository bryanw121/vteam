import { useEffect, useRef } from 'react'
import { invalidate, removeQueries } from '../lib/query'
import { clearPendingAction } from '../utils/pendingAction'
import { clearRecentSearches } from './useRecentSearches'
import { useSession } from '../contexts/session'
import { clearScrollMemory } from '../utils/scrollMemory'
import { clearChatDrafts } from '../utils/chatDrafts'
import { resetChatReadState } from './useConversations'
import { clearOfflineCopies } from '../lib/offlineClear'
import { discardSeededSnapshot, setSnapshotOwner, snapshotOwner } from '../lib/querySnapshot'

/**
 * Cache prefixes whose rows depend on who is signed in (RSVP state, unread
 * counts, the viewer's own profile...). 'feed' is not here: `useMonthEvents`
 * resets it on a user change itself. 'tags' is the same for everyone.
 */
export const USER_SCOPED_PREFIXES = ['admin', 'event', 'tournament', 'club', 'conversations', 'conversation', 'profile', 'settings', 'history', 'cheersSummary', 'friends', 'search', 'free-agents', 'notifications'] as const

/**
 * Drop user-scoped cache entries whenever the signed-in user changes (sign in,
 * sign out, switch account), so the next user never sees the previous one's
 * copy. Screens still mounted (e.g. an event page under the login screen)
 * refetch for the new user. Mount once, at the root.
 */
export function useCacheUserScope(): void {
  const { userId, loading } = useSession()
  /** `undefined` until the session has been restored once. */
  const ownerRef = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    // userId is null while the session restores; that is not "signed out".
    if (loading) return
    const previous = ownerRef.current
    ownerRef.current = userId
    // Last visit's copy (lib/querySnapshot) is only shown to the viewer it was saved for.
    const seeded = snapshotOwner()
    if (seeded !== undefined && seeded !== userId) discardSeededSnapshot()
    setSnapshotOwner(userId)
    // Games and tournaments kept for no signal (#556): gone as soon as nobody, or somebody else, is signed in.
    if (!userId || (previous && previous !== userId)) clearOfflineCopies()
    if (previous === undefined || previous === userId) return
    // A join a guest started belongs to whoever was signing in, not to the next person on this device (#229).
    if (previous && !userId) clearPendingAction()
    // Their recent searches too (#176).
    if (previous) clearRecentSearches(previous)
    USER_SCOPED_PREFIXES.forEach(p => removeQueries(p))
    USER_SCOPED_PREFIXES.forEach(p => invalidate(p))
    // Remembered scroll offsets belong to the previous user's screens too.
    clearScrollMemory()
    // So do chat reads still saving or retrying (#146).
    resetChatReadState()
    // And messages typed and not sent.
    clearChatDrafts()
  }, [userId, loading])
}
