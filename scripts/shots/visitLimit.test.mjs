// node --test scripts/shots/visitLimit.test.mjs
// Dec 19 2026 (#751): one page that never answered held the axe job for 21 minutes, until GitHub
// cancelled it, and nothing said which page. Every check that opens pages goes through visitScreen.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readyFailures, visitScreen } from './capture.mjs'

/** A browser whose pages never answer, for the first `stuck` visits; then opening one fails at once. */
function stuckBrowser(stuck) {
  const seen = { opened: 0, closed: 0 }
  return {
    seen,
    newContext: async () => {
      seen.opened++
      const hang = seen.opened <= stuck
      return {
        clock: { install: () => (hang ? new Promise(() => {}) : Promise.reject(new Error('answered'))) },
        close: async () => { seen.closed++ },
      }
    },
  }
}
const visit = browser => visitScreen(browser, 'http://x', 'terms', { route: '/terms' }, 'mobile', { visitLimitMs: 20 }, async () => null)

test('a page that is stuck twice ends, names its step, and fails the check', async () => {
  const browser = stuckBrowser(2)
  const r = await visit(browser)
  assert.deepEqual(browser.seen, { opened: 2, closed: 2 })
  assert.equal(r.stuck, 'opening the page')
  assert.equal(r.errors.length, 1)
  assert.deepEqual(readyFailures([r]), ['terms (mobile): stuck twice while opening the page'])
})

test('a page stuck once is opened again, and the second visit counts', async () => {
  const browser = stuckBrowser(1)
  const r = await visit(browser)
  assert.equal(browser.seen.opened, 2)
  assert.equal(r.stuck, undefined)
  assert.deepEqual(r.errors, ['answered'])
})
