import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardBudgetFor } from './lib/firstVisit.mjs'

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
