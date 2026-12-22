import { useEffect, useId, useState } from 'react'
import { setUnsavedForm } from '../lib/unsavedForm'
import { useSystemBack } from './useSystemBack'

/**
 * Back on a form that can lose work. `back` is the screen's own Back and Android's: `step()` first
 * when the form has steps (true: it moved), then a question when something changed, else `leave`.
 * While something is unsaved the app doesn't restart itself either (`lib/unsavedForm`). Draw a
 * ConfirmDialog with `asking`, `keep` and `discard`. The browser's own Back isn't covered: Expo
 * Router can't hold it without the address and the screen falling out of step.
 */
export function useLeaveForm({ changed, leave, step }: { changed: boolean; leave: () => void; step?: () => boolean }) {
  const id = useId()
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    setUnsavedForm(id, changed)
    return () => setUnsavedForm(id, false)
  }, [id, changed])

  function back() {
    if (step?.()) return
    if (changed) setAsking(true)
    else leave()
  }
  useSystemBack(() => { back(); return true })

  return {
    back,
    asking,
    keep: () => setAsking(false),
    discard: () => { setAsking(false); leave() },
  }
}
