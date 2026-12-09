import { queryKey } from '../../lib/query'

/** Under the game's own key, so any change to the game (a join on its page, an edit) refreshes the card. */
export function chatGameKey(eventId: string, userId: string | null): string {
  return queryKey('event', eventId, 'chat-card', userId ?? 'guest')
}
