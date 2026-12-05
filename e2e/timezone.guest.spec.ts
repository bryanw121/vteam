/**
 * A viewer outside the game's city's time zone (#195, reversed by #527): game times are the
 * city's, never the phone's. With the browser in Tokyo, an Austin session at 7:30 PM tomorrow
 * (Austin time) must show under "Tomorrow" with a 7:30pm time pill, as the share text and the
 * reminder say; before #527 it read the Tokyo clock instead. The feed is mocked
 * (e2e/schelaggMock.ts helpers), so nothing reaches the database.
 */
import { expect, test, type Route } from '@playwright/test'
import { E2E_BASE_URL as BASE_URL, SUPABASE_URL } from './env'
import { fakeExternalSession, stubOutsideHosts } from './schelaggMock'

const TOKYO = 'Asia/Tokyo'
const CITY = 'America/Chicago' // the pilot city's zone (constants/feedRegions.ts)
// Phone width: the feed groups by day there ("Tomorrow"); desktop groups by month.
test.use({ timezoneId: TOKYO, locale: 'en-US', viewport: { width: 390, height: 844 } })

/** YYYY-MM-DD for `at` in `zone`. */
function dayIn(at: Date, zone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

/** The instant at y-m-d h:min on the city's wall clock. */
function cityInstant(y: number, m: number, d: number, h: number, min: number): Date {
  const guess = Date.UTC(y, m - 1, d, h, min)
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: CITY, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(new Date(guess)).map(x => [x.type, x.value]))
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute)
  return new Date(guess - (asUtc - guess))
}

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) })

test('a Tokyo viewer sees an Austin game tomorrow at 7:30 PM as Tomorrow, 7:30 PM (the city\'s clock)', async ({ page }) => {
  const [y, m, d] = dayIn(new Date(), CITY).split('-').map(Number)
  const start = cityInstant(y, m, d + 1, 19, 30)
  const tomorrowKey = dayIn(start, CITY)
  const session = {
    ...fakeExternalSession(),
    title: 'E2E Austin Evening Session',
    starts_at: start.toISOString(),
    ends_at: new Date(start.getTime() + 2 * 3600_000).toISOString(),
  }

  await stubOutsideHosts(page, BASE_URL, SUPABASE_URL)
  await page.route('**/rest/v1/rpc/get_feed_span**', route =>
    json(route, { events: [], tournaments: [], external: [session], previews: [] }))
  await page.route('**/rest/v1/external_sessions?**', route =>
    route.request().method() === 'GET' ? json(route, [session]) : route.fallback())

  await page.goto(`${BASE_URL}/`)
  const card = page.getByTestId('external-session-card').filter({ hasText: session.title }).first()
  await expect(card).toBeVisible({ timeout: 20_000 })
  // Austin's 7:30pm, not the Tokyo phone's 10:30am the day after.
  await expect(card.getByTestId('external-session-time').first()).toContainText(/7:30\s?pm/i)

  const header = page.getByTestId(`feed-day-${tomorrowKey}`).filter({ visible: true }).first()
  await expect(header).toHaveText('Tomorrow')
})
