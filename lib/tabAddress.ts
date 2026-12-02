import type { Href } from 'expo-router'

/**
 * Put a tab's address in the bar on narrow web (phones), where the tab screens are drawn by the
 * (main) layout with no route under them. `router.navigate` to the same tab route only updates
 * its params and replaces the history entry; `router.replace` swapped the whole tabs group for a
 * new one, so every filter, sheet open or close, and tab switch rebuilt all four tab screens: the
 * screen flickered and lost its state (Dec 1 2026). `__tests__/tabAddress.test.ts` keeps the
 * tab address writes here, and `scripts/shots/keep-mounted-flow.mjs` checks the screens survive.
 */
export function setTabAddress(router: { navigate: (href: Href) => void }, href: Href): void {
  router.navigate(href)
}
