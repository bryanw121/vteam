import { useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'
import { forgetWebPushToken } from '../utils/pushNotifications'

/**
 * Signing out, the one way the app does it (Dec 4 2026: moved from Account to the bottom of
 * Profile): first stop this browser's pushes, so the next person on the device doesn't get them.
 * `__tests__/signOutOnePath.test.ts` keeps every other screen on it.
 */
export function useSignOut(): () => Promise<void> {
  return useCallback(async () => {
    await forgetWebPushToken()
    const { error } = await supabase.auth.signOut()
    if (error) toast.error("Couldn't sign out", error)
  }, [])
}
