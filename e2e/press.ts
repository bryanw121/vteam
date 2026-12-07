/**
 * Tap a control only once it is enabled.
 *
 * React Native Web marks a disabled Touchable or Button with `aria-disabled="true"`, and
 * Playwright's own "enabled" check doesn't look at that on elements without a role, so a
 * click on one still "succeeds" and silently does nothing. On a slow beta that turned into
 * failures that looked like broken features (Dec 7 2026: the chat header is only a link once
 * its conversation row has loaded, and the test tapped it while it was still "…").
 */
import { expect, type Locator } from '@playwright/test'

export async function tapWhenEnabled(control: Locator, { timeout = 15_000, dispatch = false }: { timeout?: number; dispatch?: boolean } = {}): Promise<void> {
  const target = control.first()
  await expect(target).toBeVisible({ timeout })
  await expect(target).not.toHaveAttribute('aria-disabled', 'true', { timeout })
  if (dispatch) await target.dispatchEvent('click')
  else await target.click()
}
