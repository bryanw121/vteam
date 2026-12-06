import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prsToRollBack } from './isolate-beta-copy.mjs'

test('rolls back every other unmerged PR, keeps this PR and merged ones', () => {
  assert.deepEqual(prsToRollBack([569, 563, 560, 546], '563', new Set([546])), [560, 569])
  assert.deepEqual(prsToRollBack([569, 569, 560], null, new Set()), [560, 569], 'on main: every unmerged PR')
  assert.deepEqual(prsToRollBack([563], '563', new Set()), [], 'only this PR: nothing')
  assert.deepEqual(prsToRollBack([], '1', new Set()), [])
})
