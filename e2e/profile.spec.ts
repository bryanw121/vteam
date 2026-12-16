import { test, expect } from '@playwright/test'
import { E2E_BASE_URL as BASE_URL } from './env'

test.describe('Own profile', () => {
  test('Every badge category loads its bundled artwork', async ({ page }) => {
    await page.goto(`${BASE_URL}/settings/badges`)
    const grid = page.getByTestId('badges-grid')
    await expect(grid).toBeVisible({ timeout: 20_000 })
    const images = grid.locator('img')
    await expect(images).toHaveCount(14)
    await expect.poll(async () => images.evaluateAll(nodes =>
      nodes.every(node => node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0 && new URL(node.src).pathname.includes('/badges/')),
    )).toBe(true)
  })

  test('Cheers count matches its detail screen and survives a refresh', async ({ page }) => {
    await page.goto(`${BASE_URL}/profile`)

    const profileCount = page.getByTestId('profile-cheers-count')
    await expect(profileCount).toBeVisible({ timeout: 20_000 })
    await expect(profileCount).toHaveText(/^\d+$/)
    const expectedCount = await profileCount.textContent()

    await page.reload()
    await expect(profileCount).toHaveText(expectedCount!, { timeout: 20_000 })

    await page.goto(`${BASE_URL}/settings/cheers`)
    const detailCount = page.getByTestId('cheers-received-count')
    await expect(detailCount).toBeVisible({ timeout: 20_000 })
    await expect(detailCount).toHaveText(expectedCount!)
  })
})

// Search finds players by name (#730): the buddy account, opened from its row.
test('Search finds another player and opens their profile', async ({ page }) => {
  await page.goto(`${BASE_URL}/search?q=e2ebud`)
  const buddy = page.getByTestId('search-player-b0dd1e00-0000-4000-8000-0000000e2e02')
  await expect(buddy).toBeVisible({ timeout: 20_000 })
  await buddy.click()
  await expect(page).toHaveURL(/\/profile\/b0dd1e00-0000-4000-8000-0000000e2e02/, { timeout: 20_000 })
})

test.describe('Points', () => {
  // Awards come from the server-side pass (award_event_points, pg_cron) after
  // an event ends; it is verified with SQL on beta. Here: the total renders.
  test('Own profile shows the accumulated points total', async ({ page }) => {
    await page.goto(`${BASE_URL}/profile`)
    const points = page.getByTestId('profile-points-count')
    await expect(points).toBeVisible({ timeout: 20_000 })
    await expect(points).toHaveText(/^\d+$/)
  })
})

test.describe('Go ad-free', () => {
  // Ads aren't part of vteam yet (constants/ads.ts ADS_LAUNCHED): no row, and an old link lands on Profile.
  test('is hidden while ads are off', async ({ page }) => {
    await page.goto(`${BASE_URL}/profile`)
    await expect(page.getByTestId('profile-menu-account')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('profile-menu-ad-free')).toHaveCount(0)
    await page.goto(`${BASE_URL}/settings/ad-free`)
    await expect(page).toHaveURL(/\/profile$/, { timeout: 20_000 })
    await expect(page.getByTestId('ad-free-balance')).toHaveCount(0)
  })
})
