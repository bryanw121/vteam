import { useRouter } from 'expo-router'
import { useChatGame } from './useChatGame'
import { useNeedsConnection } from '../useNeedsConnection'
import { useRequireSignIn } from '../useRequireSignIn'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { useSession } from '../../contexts/session'
import { routes } from '../../utils/routes'
import { openPage } from '../../lib/openPage'
import { chatGameAction } from '../../utils/chatGame'
import type { ChatGameCardModel } from '../../types'

/**
 * A game sent in chat, as its card needs it (refactor 11/12 part 3f): what `ChatGameCard` used to
 * read and do itself. The game and the viewer's place in it, the one button it offers
 * (`chatGameAction`), whether Join waits for a connection, and the taps: Join signs the reader up
 * from the card (a guest signs in first); every other button, the cover and Details open the game
 * page, tracked by label. The card calls it once per message (the chat screen hands it in as
 * `useChatGameCard`), so each card keeps its own joining state.
 */
export function useChatGameCard(eventId: string): ChatGameCardModel {
  const router = useRouter()
  const { userId } = useSession()
  const requireSignIn = useRequireSignIn()
  const offline = useNeedsConnection()
  const { game, isLoading, join, joining } = useChatGame(eventId)

  const action = game ? chatGameAction(game, userId) : null
  const waits = offline && action?.kind === 'join'

  function open(label: string) {
    track(ANALYTICS_EVENTS.chatGameOpened, { label })
    openPage(router, routes.event(eventId))
  }

  function onButton() {
    if (!action) return
    if (action.kind === 'join') {
      if (!requireSignIn()) return
      void join()
      return
    }
    open(action.label)
  }

  return { game, isLoading, action, waits, joining, open, onButton }
}
