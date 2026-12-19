import { expect, test } from '@playwright/test'
import { FEED_WINDOW_DAYS } from '../constants/events'
import { E2E_BASE_URL as BASE_URL } from './env'

// Runs without the shared session (see the `guest` project in playwright.config.ts).
test.describe('guest browsing', () => {
  test('events load without signing in', async ({ page }) => {
    await page.goto(`${BASE_URL}/`)
    await expect(page).toHaveURL(`${BASE_URL}/`)
    await expect(page.getByTestId('feed-filter-button').first()).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('header-sign-in').first()).toBeVisible()
  })

  test('days strip shows the month the feed covers, then two days it can\'t pick (#423, #500)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${BASE_URL}/`)
    const strip = page.getByTestId('upcoming-days-strip').first()
    await expect(strip).toBeVisible({ timeout: 20_000 })
    const days = strip.locator('[data-testid^="strip-day-"]')
    await expect(days).toHaveCount(FEED_WINDOW_DAYS + 2)
    await expect(days.nth(FEED_WINDOW_DAYS - 1)).not.toHaveAttribute('aria-disabled', 'true')
    await expect(days.nth(FEED_WINDOW_DAYS)).toHaveAttribute('aria-disabled', 'true')
  })

  test('a guest searching never looks players up (#730)', async ({ page }) => {
    const asked: string[] = []
    page.on('request', r => { if (/rpc\/search_(feed|members)/.test(r.url())) asked.push(r.url()) })
    await page.goto(`${BASE_URL}/search?q=e2ebud`)
    // Answered: nothing matches, or the buddy is hosting something right now.
    await expect(page.getByTestId('search-empty').or(page.getByTestId('search-players')).or(page.getByTestId('search-games')).first()).toBeVisible({ timeout: 20_000 })
    expect(asked.some(u => u.includes('search_feed'))).toBe(true)
    expect(asked.some(u => u.includes('search_members'))).toBe(false)
  })

  test('chat and profile ask the guest to sign in', async ({ page }) => {
    await page.goto(`${BASE_URL}/chat`)
    await expect(page.getByTestId('sign-in-prompt').first()).toBeVisible({ timeout: 20_000 })
    await page.goto(`${BASE_URL}/profile`)
    await expect(page.getByTestId('sign-in-prompt').first()).toBeVisible({ timeout: 20_000 })
  })

  test('account-only routes send guests to login, and they can keep browsing', async ({ page }) => {
    await page.goto(`${BASE_URL}/host`)
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 })
    await page.getByTestId('continue-as-guest').click()
    await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 20_000 })
    await expect(page.getByTestId('feed-filter-button').first()).toBeVisible({ timeout: 20_000 })
  })

  // The static HTML is rendered without a viewport, session or clock, so the
  // root layout renders only the splash until hydrated (app/_layout.tsx).
  // Anything that breaks that shows up as React error #418 here.
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    test(`pages hydrate without a mismatch at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const errors: string[] = []
      page.on('pageerror', err => errors.push(err.message))
      for (const path of ['/', '/clubs']) {
        await page.goto(`${BASE_URL}${path}`)
        // The phone pager keeps other tabs mounted (hidden), each with its own sign-in button.
        await expect(page.getByTestId('header-sign-in').filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 })
      }
      expect(errors.filter(m => /#418|[Hh]ydrat/.test(m))).toEqual([])
    })
  }

  test('signing in from a page and backing out returns to that page', async ({ page }) => {
    await page.goto(`${BASE_URL}/clubs`)
    await page.getByTestId('header-sign-in').first().click()
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 })
    await page.getByTestId('continue-as-guest').click()
    await expect(page).toHaveURL(`${BASE_URL}/clubs`, { timeout: 20_000 })
  })
})
