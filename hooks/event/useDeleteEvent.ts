import { useRouter } from 'expo-router'
import { useMutation } from '../../lib/query'
import { toast } from '../../lib/toast'
import { routes } from '../../utils/routes'
import { openTab } from '../../lib/openTab'
import { deleteEvent } from './actions/api'
import { forgetDeletedEvent } from './keys'
import { reportEventError } from './telemetry'

/** A host deletes their event (#354: the write moved out of the screen): back to Events, cached copies dropped. */
export function useDeleteEvent(eventId: string, userId: string | null) {
  const router = useRouter()
  return useMutation(
    () => deleteEvent(eventId),
    {
      onSuccess: () => {
        openTab(router, routes.events(), 'replace')
        forgetDeletedEvent(eventId)
      },
      onError: e => {
        reportEventError(eventId, userId, 'confirmDelete', e)
        toast.error("Couldn't delete the game", e)
      },
    },
  )
}
