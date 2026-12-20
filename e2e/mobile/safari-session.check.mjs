// node --test e2e/mobile/safari-session.check.mjs (CI's unit job). #723: how the Safari check opens
// its session. On Dec 19 2026 Appium hung up at its default 10 minutes, the check opened a second
// session beside the first on the same simulator, and the job ended before either was ready.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SESSION_LIMIT_MS } from './outcome.mjs'

const here = name => fileURLToPath(new URL(name, import.meta.url))
const pull = readFileSync(here('ios-pull.mjs'), 'utf8')
const workflow = readFileSync(here('../../.github/workflows/mobile-browsers.yml'), 'utf8')

/** Runs start-appium.sh with a stand-in Appium that answers once it is up, and gives back what it was asked. */
function start({ answers = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'appium-'))
  const tool = (name, body) => { writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`); chmodSync(join(dir, name), 0o755) }
  tool('appium', `echo "$@" > ${dir}/args`)
  tool('curl', answers ? `test -f ${dir}/args` : 'exit 1')
  tool('sleep', '/bin/sleep 0.01')
  // Never the real pkill: it would end anything on this machine that matches.
  tool('pkill', `test -f ${dir}/args && echo late >> ${dir}/killed; echo "$@" >> ${dir}/killed`)
  const run = spawnSync('bash', [here('start-appium.sh'), 'a.log'], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}` }, encoding: 'utf8' })
  const read = f => existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8').trim() : ''
  return { status: run.status, out: run.stdout, args: read('args'), killed: read('killed') }
}

test('Appium waits longer for a session than the check does', () => {
  const { status, args } = start()
  assert.equal(status, 0)
  const seconds = Number(/--keep-alive-timeout (\d+)/.exec(args)?.[1] ?? 600) // Appium's default
  assert.ok(seconds * 1000 > SESSION_LIMIT_MS, `Appium hangs up after ${seconds} s`)
  assert.match(pull, /connectionRetryTimeout: SESSION_LIMIT_MS/)
})

test('an Appium left from the first try is ended before a new one starts', () => {
  const { killed } = start()
  assert.match(killed, /-f appium --log/)
  assert.doesNotMatch(killed, /late/)
  // The stand-in above is only right if the pattern matches how Appium is really started.
  assert.match(start().args, /^--log a\.log/)
})

test('an Appium that never answers fails the step', () => {
  const { status, out } = start({ answers: false })
  assert.equal(status, 1)
  assert.match(out, /did not answer/)
})

test('one session at a time: the check never opens a second, and both tries start Appium afresh', () => {
  assert.equal(pull.match(/\bremote\(/g).length, 1)
  assert.equal(workflow.match(/start-appium\.sh/g).length, 2)
  assert.doesNotMatch(workflow, /^\s*appium --log/m)
})

test('the simulator is not restarted to give it a window', () => {
  assert.match(pull, /'appium:isHeadless': true/)
})

test('Appium does not reset a simulator the run has just booted', () => {
  // Its reset ends Safari with simctl, which hung for 8 to 11 minutes on a simulator fresh from boot.
  assert.match(pull, /'appium:noReset': true/)
})

test('a session fits inside its try, with time for the checks after it', () => {
  const limits = [...workflow.matchAll(/Pull-to-refresh on real Mobile Safari[\s\S]*?timeout-minutes: (\d+)/g)].map(m => Number(m[1]))
  assert.equal(limits.length, 2)
  for (const min of limits) assert.ok(min * 60_000 >= SESSION_LIMIT_MS + 5 * 60_000, `${min} min`)
})
