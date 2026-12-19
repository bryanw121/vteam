// node --test e2e/mobile/crash.check.mjs (CI's unit job). #723: what the phone runs really logged.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crashInLog, crashInReport, findCrash } from './crash.mjs'
import { flowsVerdict } from './flows-verdict.mjs'

// Run 49189215575 (Dec 14 2026), the retry's warm-up: filed as "environment" on the night.
const DEC_14 = `Assert that id: feed-filter-button is visible... FAILED
App crashed (SIGABRT)

Assertion is false: id: feed-filter-button is visible`
// The same run's first try: the driver, not the app.
const DRIVER = 'xcuitest.installer.LocalXCTestInstaller$IOSDriverTimeoutException: iOS driver not ready in time, consider increasing timeout'

test('a crash Maestro names is a crash; a driver that never started is not', () => {
  assert.equal(crashInLog(DEC_14), 'the app crashed (SIGABRT)')
  assert.equal(crashInLog(DRIVER), null)
  assert.equal(crashInLog('Assertion is false: id: upcoming-days-strip is not visible'), null)
})

test('logcat: our app only, Java and native', () => {
  const java = pkg => `12-15 05:40:01.000  4242  4242 E AndroidRuntime: FATAL EXCEPTION: main\n12-15 05:40:01.000  4242  4242 E AndroidRuntime: Process: ${pkg}, PID: 4242\n12-15 05:40:01.000  4242  4242 E AndroidRuntime: java.lang.RuntimeException: Unable to start activity`
  assert.equal(crashInLog(java('com.vteamvolleyball.app')), 'the app crashed: java.lang.RuntimeException: Unable to start activity')
  assert.equal(crashInLog(java('com.google.android.apps.nexuslauncher')), null)
  assert.equal(crashInLog('F libc : Fatal signal 6 (SIGABRT), code -1 (SI_QUEUE) in tid 99 (mqt_v_js), pid 88 (leyball.app)'), 'the app crashed (SIGABRT)')
  assert.equal(crashInLog('F libc : Fatal signal 11 (SIGSEGV), code 1 in tid 99 (RenderThread), pid 88 (ndroid.systemui)'), null)
})

test('an iOS crash report says why, and another app\'s is ignored', () => {
  const ips = (bundleID, body) => `${JSON.stringify({ bundleID, name: 'VTeam' })}\n${JSON.stringify(body, null, 2)}`
  const body = { exception: { type: 'EXC_CRASH', signal: 'SIGABRT' }, asi: { 'libsystem_c.dylib': ['abort() called'] } }
  assert.equal(crashInReport(ips('com.vteamvolleyball.app', body)), 'the app crashed (SIGABRT): abort() called')
  assert.equal(crashInReport(ips('com.apple.mobilesafari', body)), null)
  assert.equal(crashInReport('not a report'), null)
  assert.equal(findCrash([{ name: 'a.log', text: DEC_14 }, { name: 'VTeam.ips', text: ips('com.vteamvolleyball.app', body) }]), 'the app crashed (SIGABRT): abort() called')
  assert.equal(findCrash([{ name: 'a.log', text: DRIVER }]), null)
})

test('Dec 14 would have said CRASH: the first try was the driver, the retry the app', () => {
  const v = flowsVerdict('iPhone', { first: 'failure', firstKind: 'environment', retry: 'failure', retryKind: 'crash', detail: 'the app crashed (SIGABRT)' })
  assert.equal(v.ok, false)
  assert.match(v.line, /^CRASH on iPhone: the app crashed \(SIGABRT\)/)
})

test('the other results keep their meaning', () => {
  const ok = o => flowsVerdict('Android', o).ok
  assert.equal(ok({ first: 'success' }), true)
  assert.equal(ok({ first: 'failure', firstKind: 'environment', retry: 'success' }), true)
  assert.equal(ok({ first: 'failure', firstKind: 'flows', retry: 'skipped' }), false)
  assert.match(flowsVerdict('Android', { first: 'failure', firstKind: 'environment', retry: 'failure', retryKind: 'environment' }).line, /environment/)
  assert.match(flowsVerdict('Android', { first: 'failure', firstKind: 'environment', retry: 'failure', retryKind: 'flows', detail: 'Intro tour failed' }).line, /Intro tour failed/)
})
