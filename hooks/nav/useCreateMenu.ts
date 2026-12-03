import { useCallback, useState } from 'react'
import { useRouter } from 'expo-router'
import type { CreateMenuOption } from '../../constants'
import { useRequireSignIn } from '../useRequireSignIn'

/**
 * The Host sheet (v2, #470; was the tab bar's "+" and the top bar's Create, #426).
 * Anyone may open it ("Book a court" is public); an option that creates on vteam asks a
 * guest to sign in when picked.
 */
export function useCreateMenu() {
  const router = useRouter()
  const requireSignIn = useRequireSignIn()
  const [open, setOpen] = useState(false)
  const show = useCallback(() => setOpen(true), [])
  const hide = useCallback(() => setOpen(false), [])
  const choose = useCallback((option: CreateMenuOption) => {
    setOpen(false)
    if (option.requiresAuth && !requireSignIn()) return
    router.push(option.path)
  }, [requireSignIn, router])
  return { open, show, hide, choose }
}
