/**
 * Game reminders (#129; two by default since Dec 5 2026): Settings → Notifications → My games → Change.
 * Switches one reminder, checks it is saved to the account (survives a reload) and the line under
 * My games follows it, then restores the account's original list. The reminders themselves are sent
 * by pg_cron on the server (supabase/tests/reminders.test.sql), so they aren't waited for here.
 */
import { test, expect, type Page, type Response } from '@playwright/test'
import { E2E_BASE_URL as BASE_URL } from './env'
import { gotoReady } from './retry'

/** The settings read (GET user_settings) the screen makes on load. */
function settingsLoaded(page: Page): Promise<Response> {
  return page.waitForResponse(r => r.url().includes('/rest/v1/user_settings') && r.request().method() === 'GET', { timeout: 30_000 })
}

/** The save a reminder switch makes (an upsert carrying the list, not the seen-banner upsert). */
function settingsSaved(page: Page): Promise<Response> {
  return page.waitForResponse(
    r => r.url().includes('/rest/v1/user_settings') && r.request().method() === 'POST' && (r.request().postData() ?? '').includes('reminder_leads'),
    { timeout: 30_000 },
  )
}

const ONE_HOUR = 'reminder-lead-60'

/** A settings switch's checkbox (react-native-web puts the testID on the wrapper and the state on the input). */
const switchInput = (page: Page, id: string) => page.getByTestId(id).locator('input[role="switch"]')

async function oneHourOn(page: Page): Promise<boolean> {
  return switchInput(page, ONE_HOUR).isChecked()
}

async function openReminders(page: Page): Promise<void> {
  const myGames = page.getByTestId('notification-group-my_games')
  // A previous run may have turned My games off: turn it back on, which brings the line back.
  if (!(await switchInput(page, 'notification-group-my_games').isChecked())) await myGames.click()
  await page.getByTestId('reminders-change').click()
  await expect(page.getByTestId('reminder-sheet')).toBeVisible()
}

test('Reminders: choose when they come, saved to the account', async ({ page }) => {
  const groups = page.getByTestId('notification-groups')
  const loaded = settingsLoaded(page)
  await gotoReady(page, `${BASE_URL}/settings/notifications`, groups)
  await loaded

  await openReminders(page)
  const original = await oneHourOn(page)
  try {
    const saved = settingsSaved(page)
    await page.getByTestId(ONE_HOUR).click()
    expect((await saved).ok()).toBe(true)
    await expect(switchInput(page, ONE_HOUR)).toBeChecked({ checked: !original })

    // Saved on the account, not just on screen.
    const reloaded = settingsLoaded(page)
    await page.reload()
    await reloaded
    await expect(groups).toContainText(original ? /Reminders(?!.*1 hour before)/ : /1 hour before/, { timeout: 20_000 })
    await openReminders(page)
    await expect(switchInput(page, ONE_HOUR)).toBeChecked({ checked: !original })
  } finally {
    if ((await oneHourOn(page)) !== original) {
      const restored = settingsSaved(page)
      await page.getByTestId(ONE_HOUR).click()
      expect((await restored).ok()).toBe(true)
    }
  }
})
