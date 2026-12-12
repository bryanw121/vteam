import { useCallback } from 'react'
import { useSilencedUserIds } from './useSilencedUsers'

/**
 * Blocking someone (App Review 1.2) hides what they post from you everywhere:
 * chat already does it in MessageBubble; this does it for game, club and
 * tournament discussions. Host announcements stay visible, since they can say
 * a game moved or was called off. Shares the one blocks query and channel.
 *
 *   const hideBlocked = useHideBlocked()
 *   const shown = hideBlocked(comments, c => c.user_id)
 */
function isAnnouncement(item: unknown): boolean {
  return !!item && typeof item === 'object' && (item as { is_announcement?: unknown }).is_announcement === true
}

/** What's left of `items` once posts by people in `blocked` are taken out (announcements stay). */
export function withoutBlocked<T>(items: T[], authorOf: (item: T) => string | null | undefined, blocked: ReadonlySet<string>): T[] {
  return blocked.size === 0 ? items : items.filter(item => isAnnouncement(item) || !blocked.has(authorOf(item) ?? ''))
}

export function useHideBlocked(enabled = true) {
  const { silencedUserIds } = useSilencedUserIds(enabled)
  return useCallback(
    <T,>(items: T[], authorOf: (item: T) => string | null | undefined): T[] => withoutBlocked(items, authorOf, silencedUserIds),
    [silencedUserIds],
  )
}
