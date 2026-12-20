// node --test e2e/mobile/link-stuck.check.mjs (CI's unit job). #723: a link the iPhone simulator never
// opened gets one more try; a check that failed never does.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { flowsVerdict } from './flows-verdict.mjs'
import { refusedLink, stuckLink, unfinishedLink } from './link-stuck.mjs'

// Console output of the screenshots run 50545065563, Dec 19 2026.
const REFUSED = `Take screenshot shot__guest-dark-large__leagues... COMPLETED
Open vteam://search...com.github.michaelbull.result.UnwrapException: kotlin.Unit java.lang.IllegalStateException: An error was encountered processing the command (domain=NSPOSIXErrorDomain, code=60):
Simulator device failed to open vteam://search.
Operation timed out
Underlying error (domain=NSPOSIXErrorDomain, code=60):
	The operation couldn’t be completed. Operation timed out
`
// Maestro's log of 02-guest-event-link in run 50545065753, the same hour.
const step = (t, what) => `${t} [ INFO] maestro.cli.runner.CliConsoleListener.${/RUNNING$/.test(what) ? 'onCommandStart' : 'onCommandFinished'}: ${what}`
const UNFINISHED = [
  step('22:44:34.455', 'Assert that id: feed-filter-button is visible RUNNING'),
  step('22:44:34.879', 'Assert that id: feed-filter-button is visible COMPLETED'),
  step('22:44:34.880', 'Run _ready.yaml COMPLETED'),
  step('22:44:34.880', 'Open vteam://event/${EVENT_ID} RUNNING'),
].join('\n')
const ASSERTION = [
  UNFINISHED,
  step('22:44:40.000', 'Open vteam://event/${EVENT_ID} COMPLETED'),
  step('22:44:40.100', 'Assert that ".*Android open play.*" is visible RUNNING'),
  step('22:45:10.100', 'Assert that ".*Android open play.*" is visible FAILED'),
].join('\n')
// A flow whose first try of a `retry` step failed, in Maestro 2.14.0's words (Orchestra.retryCommand).
const LATE = [
  ASSERTION,
  '22:45:10.120 [ERROR] maestro.orchestra.Orchestra.retryCommand: Attempt 1 failed for retry command',
  'maestro.MaestroException$AssertionFailure: Assertion is false: ".*Android open play.*" is visible',
  '\tat maestro.orchestra.Orchestra.assertConditionCommand(Orchestra.kt:1)',
  step('22:45:20.100', 'Assert that ".*Android open play.*" is visible COMPLETED'),
].join('\n')

test('both real logs name the link that never opened', () => {
  assert.equal(refusedLink(REFUSED), 'vteam://search')
  assert.equal(unfinishedLink(UNFINISHED), 'vteam://event/${EVENT_ID}')
  assert.equal(stuckLink('[Failed] Event link, then Join as a guest (1m 19s)', [UNFINISHED]), 'vteam://event/${EVENT_ID}')
})

test('a check that failed, or a step cut short elsewhere, is not a link', () => {
  for (const log of [
    ASSERTION,
    `${UNFINISHED}\n${step('22:45:00.000', 'Open vteam://event/${EVENT_ID} FAILED')}`,
    step('22:44:00.000', 'Tap on "Open" RUNNING'),
    step('22:44:00.000', 'Assert that ".*Open in.*VTeam.*" is visible RUNNING'),
    '',
  ]) assert.equal(stuckLink('[Failed] Event link, then Join as a guest (1m 19s)', [log]), null)
})

test('the result names the link, not "never reached Events"', () => {
  const detail = "The simulator didn't open the link, twice in a row: 02 (vteam://event/1)"
  const env = { first: 'failure', firstKind: 'environment', detail }
  assert.match(flowsVerdict('iPhone', { ...env, retry: 'failure', retryKind: 'environment' }).line, /didn't open the link.*environment/)
  assert.equal(flowsVerdict('iPhone', { ...env, retry: 'success' }).ok, true)
})

// The two scripts themselves, with a stand-in for Maestro and the simulator. Each try of 02 (or of the
// first screenshots folder) goes as `plan` says: pass, link (never opened), check (a failed check) or crash.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
function run(script, plan) {
  const dir = mkdtempSync(join(tmpdir(), 'link-stuck-'))
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  const put = (name, body) => { writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`); chmodSync(join(bin, name), 0o755) }
  put('sleep', 'exit 0')
  put('xcrun', `[ "$2 $3" = "list devices" ] && echo '{"devices":{"iOS-26-5":[{"name":"iPhone 17","udid":"SIM"}]}}'; exit 0`)
  put('python3', 'mkdir -p "$3/bin"; for b in pip python; do printf "#!/bin/sh\\n" > "$3/bin/$b"; chmod +x "$3/bin/$b"; done')
  writeFileSync(join(dir, 'link.txt'), UNFINISHED)
  writeFileSync(join(dir, 'check.txt'), ASSERTION)
  writeFileSync(join(dir, 'refused.txt'), REFUSED)
  writeFileSync(join(dir, 'late.txt'), LATE)
  put('maestro', `
[ "$3" = test ] || exit 0
echo "$*" >> "${dir}/calls"
case "$*" in *02-guest-event-link*|*guest-dark-large.yaml*) ;; *) exit 0 ;; esac
N=$(( $(cat "${dir}/n" 2>/dev/null || echo 0) + 1 )); echo $N > "${dir}/n"
HOW=$(echo "${plan.join(' ')}" | cut -d' ' -f$N)
while [ $# -gt 0 ]; do [ "$1" = --test-output-dir ] && TO=$2; shift; done
case "$HOW" in
  pass) exit 0 ;;
  late) mkdir -p "$TO/logs"; cp "${dir}/late.txt" "$TO/logs/maestro.log"; echo "[Passed] a flow"; exit 0 ;;
  refused) cat "${dir}/refused.txt" ;;
  crash) mkdir -p "$TO/logs"; cp "${dir}/link.txt" "$TO/logs/maestro.log"; echo "App crashed (SIGABRT)" ;;
  *) mkdir -p "$TO/logs"; cp "${dir}/$HOW.txt" "$TO/logs/maestro.log"; echo "[Failed] a flow" ;;
esac
exit 1`)
  const results = join(ROOT, 'test-results/ios')
  const kept = existsSync(results)
  const r = spawnSync('bash', [script, 'VTeam.app'], {
    cwd: ROOT, encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HOME: dir, SIM: 'SIM', EVENT_ID: '1', ONLY_FLOW: '', TIMES: '1', OUT: join(dir, 'shots'), GITHUB_OUTPUT: join(dir, 'output'), GITHUB_STEP_SUMMARY: join(dir, 'summary') },
  })
  const read = f => existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : ''
  const out = { ok: r.status === 0, log: r.stdout + r.stderr, output: read('output'), tries: Number(read('n')), calls: read('calls').trim().split('\n').length }
  rmSync(dir, { recursive: true, force: true })
  if (!kept) rmSync(results, { recursive: true, force: true })
  return out
}

test('run.sh runs a flow once more only when its link never opened', () => {
  const all = run('e2e/ios/run.sh', ['pass'])
  assert.equal(all.ok, true, all.log)
  for (const how of ['link', 'refused']) {
    const again = run('e2e/ios/run.sh', [how, 'pass'])
    assert.equal(again.ok, true, again.log)
    assert.deepEqual([again.tries, again.calls], [2, all.calls + 1])
  }
  const check = run('e2e/ios/run.sh', ['check', 'pass'])
  assert.deepEqual([check.ok, check.tries], [false, 1])
  assert.match(check.output, /failure=flows\ndetail=Failed: 02-guest-event-link\n/)
  const crash = run('e2e/ios/run.sh', ['crash', 'pass'])
  assert.deepEqual([crash.ok, crash.tries], [false, 1])
  assert.match(crash.output, /failure=crash/)
})

test('run.sh: twice is the environment, and a check that fails the second time still fails the run', () => {
  const twice = run('e2e/ios/run.sh', ['link', 'link'])
  assert.deepEqual([twice.ok, twice.tries], [false, 2])
  assert.match(twice.output, /failure=environment\ndetail=The simulator didn't open the link, twice in a row: 02-guest-event-link-again \(vteam:/)
  const then = run('e2e/ios/run.sh', ['link', 'check'])
  assert.deepEqual([then.ok, then.tries], [false, 2])
  assert.match(then.output, /failure=flows\ndetail=Failed: 02-guest-event-link-again\n/)
})

test('run.sh says when a flow passed only after a retry, and stays green', () => {
  const late = run('e2e/ios/run.sh', ['late'])
  assert.equal(late.ok, true, late.log)
  assert.match(late.log, /::warning title=.*::02-guest-event-link: 1 failed try inside it \(22:45:10 Assertion is false/)
  assert.match(late.log, /all flows passed \(6 run in all; only after a retry: 02-guest-event-link\)/)
  assert.match(late.log, /What 02-guest-event-link saw[\s\S]*Steps of 02-guest-event-link[\s\S]*Attempt 1 failed for retry command/)
  const again = run('e2e/ios/run.sh', ['link', 'late'])
  assert.match(again.log, /only after a retry: 02-guest-event-link-again\)/)
  assert.doesNotMatch(run('e2e/ios/run.sh', ['pass']).log, /only after a retry/)
})

test('shots.sh takes a folder once more only when a link never opened', () => {
  const again = run('e2e/ios/shots.sh', ['refused', 'pass'])
  assert.deepEqual([again.ok, again.tries], [true, 2], again.log)
  assert.match(again.log, /::warning::guest-dark-large: the simulator didn't open vteam:\/\/search/)
  const twice = run('e2e/ios/shots.sh', ['refused', 'refused'])
  assert.deepEqual([twice.ok, twice.tries], [false, 2])
  assert.match(twice.log, /didn't open vteam:\/\/search, twice in a row/)
  for (const how of ['check', 'crash']) {
    const once = run('e2e/ios/shots.sh', [how, 'pass'])
    assert.deepEqual([once.ok, once.tries], [false, 1])
  }
})
