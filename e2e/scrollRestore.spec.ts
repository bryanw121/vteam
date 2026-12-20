import { devices, expect, test, type Page } from '@playwright/test'
import { E2E_BASE_URL as BASE_URL, E2E_RUN_TAG } from './env'
import { signInE2eClient } from './eventsFixtures'

// On a phone browser, going back to the Profile tab used to land at the top:
// the browser's back (what the iPhone swipe-back does) remounts the tab screens,
// and leaving document-scroll mode scrolls the window to 0. DocScrollView now
// remembers the offset (utils/scrollMemory) and puts it back. Phone viewport,
// so Profile is in doc-scroll mode and the window is what scrolls. The Events
// cases (#254) cover the desktop feed (an inner ScrollView) and the phone feed's
// first frame after Back.

async function openProfileScrolledDown(page: Page): Promise<number> {
  await page.goto(`${BASE_URL}/`)
  await page.getByText('Me', { exact: true }).last().click()
  const account = page.getByTestId('profile-menu-account')
  await expect(account).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => page.evaluate(() => document.body.classList.contains('doc-scroll'))).toBe(true)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100)
  // Let the scroll event land before navigating away.
  await page.waitForTimeout(200)
  return page.evaluate(() => window.scrollY)
}

async function openAccountSettings(page: Page) {
  await page.getByTestId('profile-menu-account').click()
  await expect(page).toHaveURL(/\/settings\/account$/)
}

// A phone without `defaultBrowserType`: Playwright refuses that option inside a
// describe group (it forces a new worker), and this file also runs a desktop group.
const { defaultBrowserType, ...PHONE } = devices['Pixel 7']
void defaultBrowserType

test.describe('Scroll position after going back', () => {
  test.use(PHONE)

  test('browser back (the iPhone swipe) returns to the same place on Profile', async ({ page }) => {
    const y = await openProfileScrolledDown(page)
    await openAccountSettings(page)
    await page.goBack()
    await expect(page.getByTestId('profile-menu-account')).toBeVisible({ timeout: 20_000 })
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 }).toBeGreaterThan(y - 5)
  })

  test("the header's back button returns to the same place on Profile", async ({ page }) => {
    const y = await openProfileScrolledDown(page)
    await openAccountSettings(page)
    await page.getByTestId('screen-header-back').locator('visible=true').first().click()
    await expect(page.getByTestId('profile-menu-account')).toBeVisible({ timeout: 20_000 })
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 }).toBeGreaterThan(y - 5)
  })
})

/**
 * Opens Book a court from the Host sheet without moving the page: Host sits in the Events header
 * (v2, #470), scrolled out of view here, and a normal click would scroll back to the top first,
 * the very offset these tests check is not restored. A DOM click() fires onPress (react-native-web
 * presses on the native click event) without scrolling.
 */
async function openBookACourt(page: Page) {
  await page.evaluate(() => {
    const host = [...document.querySelectorAll<HTMLElement>('[data-testid="create-menu-button"]')].find(el => el.offsetParent !== null)
    host?.click()
  })
  const option = page.getByTestId('create-menu-venue-book-a-court').filter({ visible: true }).first()
  await expect(option).toBeVisible()
  await option.evaluate(el => (el as HTMLElement).click())
  await expect(page).toHaveURL(/\/book/, { timeout: 20_000 })
}

/** The scrollTop of the scrolled area on desktop (the feed's ScrollView), or the window's offset on a phone. */
function feedOffset(page: Page): Promise<number> {
  return page.evaluate(() => {
    let top = window.scrollY
    for (const d of document.querySelectorAll('div')) if (d.scrollTop > top && d.offsetParent !== null) top = d.scrollTop
    return top
  })
}

test.describe('Events keeps its place after going back (#254)', () => {
  // Its own games, so the feed is always tall enough to scroll, whatever else is on beta right
  // now (Dec 3 2026: with two cards per row and a quiet beta, the feed didn't scroll at all).
  // Its own prefix: this shard runs beside the events shard, whose cleanup deletes every
  // `[e2e <tag>]` game of the run (Dec 19 2026: it ran 2 s into these tests).
  const PREFIX = `[e2e-scroll ${E2E_RUN_TAG}]`
  let seeded: string[] = []
  test.beforeAll(async () => {
    const { supabase, userId } = await signInE2eClient()
    const rows = Array.from({ length: 12 }, (_, i) => {
      const d = new Date()
      // Three weeks out: clear of the days other specs' fixtures use (a busy desktop day shows 4).
      d.setDate(d.getDate() + 20 + Math.floor(i / 2))
      d.setHours(9 + (i % 2) * 8, 0, 0, 0)
      return {
        title: `${PREFIX} Scroll ${i + 1}`, description: 'Ephemeral e2e fixture — safe to ignore.',
        location: 'E2E Gym', event_date: d.toISOString(), duration_minutes: 90, max_attendees: 12, created_by: userId,
      }
    })
    const { data, error } = await supabase.from('events').insert(rows).select('id')
    if (error) throw new Error(`Failed to seed scroll events: ${error.message}`)
    seeded = (data ?? []).map(r => r.id as string)
    await supabase.auth.signOut({ scope: 'local' })
  })
  test.afterAll(async () => {
    if (!seeded.length) return
    const { supabase } = await signInE2eClient()
    await supabase.from('events').delete().in('id', seeded)
    await supabase.auth.signOut({ scope: 'local' })
  })

  test.describe('desktop', () => {
    // Short enough that the feed (two cards per row since #470) always has room to scroll.
    test.use({ viewport: { width: 1280, height: 640 } })

    test('browser Back from a pushed screen returns the feed to the same offset', async ({ page }) => {
      await page.goto(`${BASE_URL}/`)
      await expect(page.getByTestId('events-feed')).toBeVisible({ timeout: 20_000 })
      // Beta can be slow: the feed's container shows before its cards, so keep scrolling until it moves.
      await expect(page.getByTestId('event-card').first()).toBeVisible({ timeout: 30_000 })
      await page.mouse.move(640, 400)
      await expect.poll(async () => {
        for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 150); await page.waitForTimeout(50) }
        return feedOffset(page)
      }, { timeout: 20_000 }).toBeGreaterThan(100)
      await page.waitForTimeout(300) // let the throttled scroll event record the offset
      const y = await feedOffset(page)
      await openBookACourt(page)
      await page.goBack()
      await expect(page.getByTestId('events-feed')).toBeVisible({ timeout: 20_000 })
      await expect.poll(() => feedOffset(page), { timeout: 5_000 }).toBeGreaterThan(y - 5)
    })
  })

  test.describe('phone', () => {
    test.use(PHONE)

    test('browser Back never paints the top of Events before the remembered offset', async ({ page }) => {
      await page.goto(`${BASE_URL}/`)
      await expect(page.getByTestId('events-feed')).toBeVisible({ timeout: 20_000 })
      await expect.poll(() => page.evaluate(() => document.body.classList.contains('doc-scroll'))).toBe(true)
      // Beta can be slow: the feed's container shows before its cards, and with none the page can't scroll.
      // Any card: this spec's games are three weeks out, often next month, which a phone loads only
      // when this month is too thin to scroll, so the first cards can all be other venues' sessions.
      await expect(page.getByTestId('event-card').or(page.getByTestId('external-session-card')).first()).toBeVisible({ timeout: 30_000 })
      // The other cards can arrive a moment later: scroll again until the page is tall enough.
      await expect.poll(() => page.evaluate(() => {
        window.scrollTo(0, Math.min(900, document.documentElement.scrollHeight - window.innerHeight))
        return window.scrollY
      })).toBeGreaterThan(220)
      await page.waitForTimeout(400)
      const y = await page.evaluate(() => window.scrollY)
      await openBookACourt(page)
      // From the moment Back starts, record every frame where the filter chips are on screen at the wrong offset.
      await page.evaluate((target) => {
        const w = window as unknown as { __topFrames: number[] }
        w.__topFrames = []
        const start = performance.now()
        const tick = () => {
          const chip = document.querySelector('[data-testid="feed-filter-button"]') as HTMLElement | null
          if (chip && chip.offsetParent !== null && getComputedStyle(chip).visibility !== 'hidden' && window.scrollY < target - 5) {
            const r = chip.getBoundingClientRect()
            if (r.bottom > 0 && r.top < window.innerHeight) w.__topFrames.push(Math.round(performance.now() - start))
          }
          if (performance.now() - start < 2000) requestAnimationFrame(tick)
        }
        window.addEventListener('popstate', () => requestAnimationFrame(tick), { once: true })
      }, y)
      await page.goBack()
      await expect(page.getByTestId('events-feed')).toBeVisible({ timeout: 20_000 })
      await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 }).toBeGreaterThan(y - 5)
      await page.waitForTimeout(500)
      expect(await page.evaluate(() => (window as unknown as { __topFrames: number[] }).__topFrames)).toEqual([])
    })
  })
})
