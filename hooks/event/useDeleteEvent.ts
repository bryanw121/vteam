import { useRouter } from 'expo-router'
import { useMutation } from '../../lib/query'
import { toast } from '../../lib/toast'
import { CANCEL_GAME_COPY } from '../../constants/copy'
import { routes } from '../../utils/routes'
import { openTab } from '../../lib/openTab'
import { cancelEvent } from './actions/api'
import { forgetDeletedEvent } from './keys'
import { reportEventError } from './telemetry'

/** Why the server said no, in the player's words (cancel_event's codes); anything else is the generic message. */
const REFUSED: Record<string, string> = { '22023': CANCEL_GAME_COPY.started, '42501': CANCEL_GAME_COPY.hostOnly }

/**
 * A host calls off their game (#354: the write moved out of the screen): back to Events, cached copies
 * dropped. The server cancels it when others are on it and deletes it when nobody is; the toast says which.
 */
export function useDeleteEvent(eventId: string, userId: string | null) {
  const router = useRouter()
  return useMutation(
    () => cancelEvent(eventId),
    {
      onSuccess: result => {
        openTab(router, routes.events(), 'replace')
        forgetDeletedEvent(eventId)
        if (result === 'cancelled') toast.show({ variant: 'success', message: CANCEL_GAME_COPY.cancelled })
      },
      onError: e => {
        reportEventError(eventId, userId, 'confirmDelete', e)
        // useMutation wraps the server's answer: the code is on its cause.
        const refused = REFUSED[(e.cause as { code?: string } | undefined)?.code ?? '']
        if (refused) toast.show({ title: CANCEL_GAME_COPY.failed, message: refused, variant: 'error' })
        else toast.error(CANCEL_GAME_COPY.failed, e)
      },
    },
  )
}
