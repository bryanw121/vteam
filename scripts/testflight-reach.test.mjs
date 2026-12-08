import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BUILD_ARGS, decide, iosRuntime, newestBuild, submitArgs } from './testflight-reach.mjs'

test('reads the iOS runtime from eas update --json', () => {
  assert.equal(iosRuntime([{ platform: 'android', runtimeVersion: 'a' }, { platform: 'ios', runtimeVersion: 'i' }]), 'i')
  assert.equal(iosRuntime([]), null)
  assert.equal(iosRuntime(null), null)
})

test('picks the newest finished build', () => {
  const b = newestBuild([
    { id: '1', status: 'FINISHED', createdAt: '2026-12-04T21:28:00Z' },
    { id: '2', status: 'ERRORED', createdAt: '2026-12-05T10:00:00Z' },
    { id: '3', status: 'FINISHED', createdAt: '2026-12-05T06:00:00Z' },
  ])
  assert.equal(b.id, '3')
  assert.equal(newestBuild([]), null)
})

// Expo builds are limited (15 iPhone builds a month on the free plan): a merge builds only when its
// native code has no finished build, and submits each build once.
test('builds only when there is no build for the native code, and submits a build once', () => {
  assert.equal(decide(null, false), 'build')
  assert.equal(decide({ id: 'x' }, false), 'submit')
  assert.equal(decide({ id: 'x' }, true), 'already-sent')
})

// Dec 5 2026: an update was published for native code whose iPhone build was never uploaded, so
// TestFlight's Build 5 never got it. Every phone update must check its build reached TestFlight.
test('the phone update workflow puts the build for each update on TestFlight', () => {
  const wf = readFileSync(new URL('../.github/workflows/phone-update.yml', import.meta.url), 'utf8')
  assert.match(wf, /eas update [^\n]*--json > "\$RUNNER_TEMP\/updates\.json"/)
  assert.match(wf, /node scripts\/testflight-reach\.mjs "\$RUNNER_TEMP\/updates\.json"/)
  assert.ok(wf.indexOf('node scripts/testflight-reach.mjs') > wf.indexOf('eas update --channel'), 'runs after publishing')
})

test('builds iOS production and waits, never submitting to App Review', () => {
  assert.deepEqual(BUILD_ARGS.slice(0, 5), ['build', '-p', 'ios', '--profile', 'production'])
  assert.ok(BUILD_ARGS.includes('--wait'))
  assert.ok(!BUILD_ARGS.some(a => /submit/.test(a)), 'uploads separately, with its notes')
})

test('submits to the internal group with the What to Test notes', () => {
  const args = submitArgs('b1', 'New: chat notifications.\n')
  assert.deepEqual(args.slice(0, 4), ['submit', '-p', 'ios', '--id'])
  assert.equal(args[args.indexOf('-g') + 1], 'Team (Expo)')
  assert.equal(args[args.indexOf('--what-to-test') + 1], 'New: chat notifications.')
  assert.ok(!submitArgs('b1', '').includes('--what-to-test'))
})
