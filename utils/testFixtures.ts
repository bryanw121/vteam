/**
 * Rows the automated suites create on the beta database are titled `[e2e <run>] …` or
 * `[int <run>] …` (e2e/eventsFixtures.ts, e2e/integration/helpers.ts) and come and go with
 * every run. The beta site shows friends unfinished work on that same database, so it leaves
 * them out of the Events feed (UAT Dec 5 2026, #542: "[e2e r4756…] Scroll 1…12" at 3:00 AM and
 * "Next up" pointing at one). Only the beta site: the suites themselves look for these rows.
 */
const TEST_ROW = /^\[(e2e|int)\s[^\]]*\]/i

export function isTestFixtureTitle(title: string | null | undefined): boolean {
  return !!title && TEST_ROW.test(title.trim())
}
