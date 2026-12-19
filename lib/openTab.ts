import { Platform } from 'react-native'
import type { Href } from 'expo-router'
import { TABS } from '../constants/navigation'
import { routes } from '../utils/routes'

type TabRouter = {
  push: (href: Href) => void
  replace: (href: Href) => void
  dismissTo: (href: Href) => void
}

/** Whether an address is one of the four tabs (with or without filters), or the app's own start (`routes.app()`). */
export function isTabAddress(href: string): boolean {
  const path = href.split(/[?#]/)[0]
  return path === String(routes.app()) || TABS.some(tab => tab.path === path)
}

/**
 * Go to an address that is, or may be, a tab (#737). On phones the four tabs are one screen at the
 * bottom of the stack: going to one closes what is open over it, where `push` and `replace` put a
 * second copy of all four on top (its own feed, chats and timers). Any other address, and the web,
 * go the way the caller asks. `__tests__/tabLinks.test.tsx` checks, and fails on a direct
 * `router.push` / `router.replace` to a tab.
 */
export function openTab(router: TabRouter, href: Href, how: 'push' | 'replace'): void {
  const address = String(href)
  if (Platform.OS !== 'web' && isTabAddress(address)) {
    router.dismissTo(address === String(routes.app()) ? routes.events() : href)
    return
  }
  if (how === 'push') router.push(href)
  else router.replace(href)
}
