// node --test e2e/mobile/retried.check.mjs (CI's unit job). #723: a flow that passed only after a retry says so.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { failedTries, retriedLine } from './retried.mjs'

const failed = (t, n) => [
  `${t}.120 [ERROR] maestro.orchestra.Orchestra.retryCommand: Attempt ${n} failed for retry command`,
  'maestro.MaestroException$AssertionFailure: Assertion is false: ".*Android open play.*" is visible',
  '\tat maestro.orchestra.Orchestra.assertConditionCommand(Orchestra.kt:1)',
].join('\n')

test('each failed try is told with its time and its check', () => {
  const tries = failedTries(`${failed('16:02:40', 1)}\n${failed('16:03:17', 2)}`)
  assert.deepEqual(tries.map(t => [t.at, t.attempt]), [['16:02:40', 1], ['16:03:17', 2]])
  assert.match(retriedLine(tries), /^2 failed tries inside it \(16:02:40 Assertion is false: .* is visible; 16:03:17 /)
})

test('an optional step that failed, or a clean log, is not a retry', () => {
  const clean = '16:02:40.1 [ INFO] maestro.cli.runner.CliConsoleListener.onCommandFinished: Assert that "Open" is visible WARNED'
  assert.equal(retriedLine(failedTries(clean)), null)
  assert.equal(retriedLine(failedTries('')), null)
})

test('a try with no reason after it is still told', () => {
  assert.match(retriedLine(failedTries('16:02:40.1 [ERROR] x: Attempt 1 failed for retry command')), /^1 failed try inside it \(16:02:40 no reason logged\)$/)
})
