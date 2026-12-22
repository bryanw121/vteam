import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardBudgetFor, nextBudget } from './lib/firstVisit.mjs'

test('the card budget grows on a slower runner, never shrinks on a faster one', () => {
  const budget = { cardMs: 3100, calibrationMs: 400 }
  assert.equal(cardBudgetFor(budget, 400), 3100)
  assert.equal(cardBudgetFor(budget, 520), 4030)
  assert.equal(cardBudgetFor(budget, 300), 3100)
})

test('without a calibration on either side the written budget holds', () => {
  assert.equal(cardBudgetFor({ cardMs: 3100 }, 500), 3100)
  assert.equal(cardBudgetFor({ cardMs: 3100, calibrationMs: 400 }, null), 3100)
  assert.equal(cardBudgetFor({}, 500), null)
})

test('--update only lowers, whatever the runner, and --raise is asked for by name', () => {
  const old = { scriptsKB: 2491, cardMs: 3100, realFeedCardMs: 3600, calibrationMs: 183 }
  const slowRunner = { scriptsKB: 2420, cardMs: 9000, realFeedCardMs: 9000, calibrationMs: 366 }
  assert.deepEqual(nextBudget(old, slowRunner), { scriptsKB: 2469, cardMs: 3100, realFeedCardMs: 3600, calibrationMs: 183 })
  assert.equal(nextBudget(old, { ...slowRunner, scriptsKB: 2600 }).scriptsKB, 2491)
  assert.equal(nextBudget(old, { ...slowRunner, scriptsKB: 2600 }, true).scriptsKB, 2652)
  // Twice as slow a runner: 4000 ms there is 2000 ms where the budget was written.
  assert.equal(nextBudget(old, { ...slowRunner, cardMs: 4000 }).cardMs, 2500)
})
