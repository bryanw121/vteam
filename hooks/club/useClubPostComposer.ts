import { useState } from 'react'
import { failedWriteMessage } from '../../lib/toast'
import { getSessionUser } from '../../lib/sessionUser'
import { CLUB_POST_BODY_MAX } from '../../constants/clubFeed'
import { useNeedsConnection } from '../useNeedsConnection'
import { createClubPost } from './api'
import type { ClubPostComposerModel } from '../../types'

/**
 * The New club post composer's text, save and error (refactor 11/12 part 3h): what
 * `ClubPostComposerModal` used to hold itself. The error is shown under the box, not toasted: the
 * composer is a Modal, which on native sits above any toast (#228).
 */
export function useClubPostComposer(clubId: string, onClose: () => void, onCreated: () => void): ClubPostComposerModel {
  const offline = useNeedsConnection()
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    const trimmed = body.trim()
    if (!trimmed) return
    const uid = (await getSessionUser())?.id
    if (!uid) {
      setError('Sign in to post.')
      return
    }
    if (trimmed.length > CLUB_POST_BODY_MAX) {
      setError(`Posts can be at most ${CLUB_POST_BODY_MAX} characters.`)
      return
    }
    setError(null)
    setBusy(true)
    try {
      await createClubPost(clubId, uid, trimmed)
      setBody('')
      onCreated()
      onClose()
    } catch (e: unknown) {
      setError(`Couldn't post. ${failedWriteMessage(e)}`)
    } finally {
      setBusy(false)
    }
  }

  function handleClose() {
    if (busy) return
    setBody('')
    setError(null)
    onClose()
  }

  return { offline, body, setBody, busy, error, submit, handleClose }
}
