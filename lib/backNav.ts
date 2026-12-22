import type { Href, useRouter } from 'expo-router'
import { openTab } from './openTab'

type Router = ReturnType<typeof useRouter>

/** Native: nothing to track; the stack knows what's under the screen. */
export function startBackTracking(): void {}

/** Web only (backNav.web.ts). */
export function backGoesToParent(): void {}

/**
 * The one way the app goes Back: to the screen the player came from, else to `fallback`
 * (the screen's parent) when nothing is under it. Every Back in the app goes through this (`__tests__/noDirectBack.test.ts`).
 */
export function navigateBack(router: Router, fallback: Href): void {
  if (router.canGoBack()) router.back()
  else openTab(router, fallback, 'replace')
}
