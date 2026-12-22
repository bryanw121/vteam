/**
 * Tournament happy path: create → register → generate → record the final →
 * completed, with the podium on the Results tab and the tournament under Past.
 *
 * Signed in as the e2e account (stored session from auth.setup.ts). beforeAll
 * creates a run-tagged club (hosting needs one); afterAll deletes it, which
 * cascades to the tournament. The second team is added through the API as the
 * organizer, since one account captains one team.
 *
 * Bracket-only with two teams keeps it to one match: the final.
 */
import { test, expect, type Page } from '@playwright/test'
import { E2E_BASE_URL as BASE_URL } from './env'
import { gotoReady, withSetupRetry } from './retry'
import { tapWhenEnabled } from './press'
import {
  CLUB_NAME, MY_TEAM, RIVAL_TEAM, TOURNAMENT_TITLE, addRivalTeam, cleanupTournamentClub, seedTournamentClub,
} from './tournamentFixtures'

test.describe.configure({ mode: 'serial' })

function inDays(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Press a React Native Web touchable. dispatchEvent skips Playwright's viewport
 * check, which fails for buttons inside bottom sheets and horizontal scrollers.
 */
async function press(page: Page, testId: string) {
  await page.getByTestId(testId).first().dispatchEvent('click')
}

/** Press a Button only once it is enabled (e2e/press.ts). */
const pressWhenEnabled = (page: Page, testId: string) => tapWhenEnabled(page.getByTestId(testId), { dispatch: true })

// Saves are checked by what the screen shows next, never by waiting on one network response
// (#577: on a slow beta a 20 s waitForResponse failed while the screen got there a moment later).
// __tests__/e2eNoResponseWaits.test.ts keeps response waits out of these specs.

async function openTab(page: Page, tab: string) {
  await press(page, `tournament-tab-${tab}`)
}

/** On to step 2; a wide window shows both steps at once, with no Next. */
async function toHowItPlays(page: Page) {
  const next = page.getByTestId('tournament-wizard-continue')
  if (await next.count()) await next.click({ force: true })
  await expect(page.getByTestId('tournament-line-format')).toBeVisible()
}

/** What the edit test writes into the description (#402). */
const EDITED_NOTE = 'Edited by the e2e host: bring water.'

test.describe('Tournament flow', () => {
  let tournamentUrl = ''

  test.beforeAll(async () => { await withSetupRetry(seedTournamentClub, { label: 'seed club' }) })
  test.afterAll(async () => { await withSetupRetry(cleanupTournamentClub, { label: 'clean club' }) })

  test.beforeEach(async ({ page }) => {
    page.on('pageerror', err => console.error(`[page error] ${err.message}`))
  })

  test('host creates and publishes a bracket tournament', async ({ page }) => {
    const titleField = page.getByPlaceholder('e.g. Summer Slam 2026')
    await gotoReady(page, `${BASE_URL}/tournament/create`, titleField)
    // The club list loads after the form: wait for it before picking.
    const clubsOnly = page.getByTestId('tournament-who-clubs')
    await expect(clubsOnly).toBeVisible({ timeout: 20_000 })
    await clubsOnly.click({ force: true })
    // The form's own club option: the desktop left rail lists the club too.
    const clubOption = page.getByTestId('tournament-club-option').filter({ hasText: CLUB_NAME })
    await expect(clubOption).toBeVisible({ timeout: 20_000 })
    await titleField.fill(TOURNAMENT_TITLE)
    // "My clubs only" ticks every club of theirs, this one with them.
    await expect(clubOption).toHaveAttribute('aria-checked', 'true')
    await page.getByTestId('tournament-day').fill(inDays(7))
    await page.getByTestId('tournament-time').fill('09:00')
    await toHowItPlays(page)

    await press(page, 'tournament-line-format')
    await press(page, 'tournament-format-bracket')
    await press(page, 'tournament-sheet-done')

    await page.getByTestId('tournament-publish').click({ force: true })
    await expect(page).toHaveURL(/\/tournament\/[0-9a-f-]{36}$/, { timeout: 20_000 })
    tournamentUrl = page.url()
    await expect(page.getByText(TOURNAMENT_TITLE).first()).toBeVisible()
    await expect(page.getByTestId('tournament-status').first()).toContainText('Sign-ups open')
  })

  test('host registers a team', async ({ page }) => {
    test.skip(!tournamentUrl, 'needs the tournament from the previous test')
    await gotoReady(page, tournamentUrl, page.getByTestId('tournament-tab-teams'))
    // The button or the team, never `networkidle` (Dec 21 2026): on a slow beta that used up the first try,
    // and on the retry a button that came late read as "already registered". A first attempt that did
    // register shows its team on the Teams tab; the button is on Overview.
    const team = page.getByText(MY_TEAM, { exact: true }).first()
    await openTab(page, 'teams')
    const registered = test.info().retry > 0 && await team.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)
    if (!registered) {
      await openTab(page, 'overview')
      await expect(page.getByTestId('register-team').first()).toBeVisible({ timeout: 45_000 })
      await pressWhenEnabled(page, 'register-team')
      const name = page.getByPlaceholder('e.g. Block Party')
      await expect(name).toBeVisible()
      await name.fill(MY_TEAM)
      await pressWhenEnabled(page, 'register-submit')
      // The sheet closes once the team is saved; still open means the save failed or is stuck.
      await expect(page.getByTestId('register-submit')).toBeHidden({ timeout: 20_000 })
    }
    await openTab(page, 'teams')
    await expect(team).toBeVisible({ timeout: 20_000 })
  })

  test('host edits the tournament: same wizard, filled in, one Save that tells the players (#402)', async ({ page }) => {
    test.skip(!tournamentUrl, 'needs the tournament from the previous tests')
    await gotoReady(page, tournamentUrl, page.getByTestId('tournament-edit-button'))
    await press(page, 'tournament-edit-button')
    const description = page.getByTestId('tournament-note')
    await expect(page.getByText(/^Edit tournament\.?$/).first()).toBeVisible({ timeout: 20_000 })
    // Seeded from the saved tournament, not a blank draft.
    await expect(page.getByPlaceholder('e.g. Summer Slam 2026')).toHaveValue(TOURNAMENT_TITLE, { timeout: 20_000 })
    await toHowItPlays(page)
    await description.fill(EDITED_NOTE)
    await pressWhenEnabled(page, 'tournament-edit-save')
    await expect(page).toHaveURL(/\/tournament\/[0-9a-f-]{36}$/, { timeout: 20_000 })
    await expect(page.getByText(EDITED_NOTE).first()).toBeVisible({ timeout: 20_000 })
  })

  test('schedule generates a bracket; recording the final completes the tournament', async ({ page }) => {
    test.skip(!tournamentUrl, 'needs the tournament from the previous tests')
    const tournamentId = tournamentUrl.split('/').pop() as string
    await withSetupRetry(() => addRivalTeam(tournamentId), { label: 'add rival team' })
    await gotoReady(page, tournamentUrl, page.getByTestId('tournament-tab-schedule'))
    await openTab(page, 'schedule')
    // On a retry the bracket may already exist; generate only when the button is there.
    await page.waitForLoadState('networkidle')
    if (await page.getByTestId('generate-schedule').count()) {
      await pressWhenEnabled(page, 'generate-schedule')
    }
    await expect(page.getByText('Final', { exact: true }).first()).toBeVisible({ timeout: 20_000 })

    const recordResult = page.locator('[data-testid^="record-result-"]').first()
    await expect(recordResult).toBeVisible()
    await recordResult.dispatchEvent('click')
    await page.getByTestId('set-1-a').fill('25')
    await page.getByTestId('set-1-b').fill('20')
    await page.getByTestId('set-2-a').fill('25')
    await page.getByTestId('set-2-b').fill('18')
    await pressWhenEnabled(page, 'result-save')

    // Status flips to Completed (points PR #100 awards on this), and the podium shows.
    await expect(page.getByTestId('tournament-status').first()).toContainText('Completed', { timeout: 20_000 })
    await openTab(page, 'results')
    const podium = page.getByTestId('tournament-podium')
    await expect(podium).toBeVisible()
    await expect(podium.getByText(/Diggers|Rivals/).first()).toBeVisible()
  })

  test('the finished tournament is listed under Past', async ({ page }) => {
    test.skip(!tournamentUrl, 'needs the tournament from the previous tests')
    await gotoReady(page, `${BASE_URL}/tournaments`, page.getByTestId('tournaments-past'))
    await press(page, 'tournaments-past')
    await expect(page.getByText(TOURNAMENT_TITLE, { exact: true }).first()).toBeVisible({ timeout: 15_000 })
  })

  // Our team (seed 1 by registration order, team A in the final) won 2-0, so
  // the e2e account holds a gold trophy for this tournament.
  test('trophies land on the winners\' profiles', async ({ page }) => {
    test.skip(!tournamentUrl, 'needs the finished tournament')
    const caseBlock = page.getByTestId('trophy-case').filter({ visible: true }).first()
    await gotoReady(page, `${BASE_URL}/profile`, caseBlock)
    await expect(caseBlock.getByText(TOURNAMENT_TITLE).first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('trophy-count-1').filter({ visible: true }).first()).not.toHaveText('—')
  })

  // TODO(#7): enable once the registration-rules migration is applied to beta:
  // registering after the deadline is refused by the server, not just hidden.
  test.skip('registration after the deadline is refused server-side', async () => {})
})
