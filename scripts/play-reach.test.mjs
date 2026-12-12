import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { BUILD_ARGS, androidRuntime, submitArgs } from './play-reach.mjs'

test('reads the Android runtime from the publish output', () => {
  assert.equal(androidRuntime([{ platform: 'ios', runtimeVersion: 'i' }, { platform: 'android', runtimeVersion: 'a' }]), 'a')
  assert.equal(androidRuntime([]), null)
  assert.equal(androidRuntime(null), null)
})

test('builds an Android store bundle and uploads it to the closed test only', () => {
  assert.deepEqual(BUILD_ARGS.slice(0, 5), ['build', '-p', 'android', '--profile', 'production'])
  assert.ok(BUILD_ARGS.includes('--wait'))
  assert.deepEqual(submitArgs('b1').slice(0, 4), ['submit', '-p', 'android', '--id'])
  const track = JSON.parse(readFileSync(new URL('../eas.json', import.meta.url), 'utf8')).submit.production.android.track
  assert.notEqual(track, 'production', 'merges never go to the public Play listing')
})

// Dec 12 2026: only iPhones got new builds on merge, so Android stayed on a Dec 8 build that no
// update could reach. Every store platform in app.json must have its own reach step after the publish.
test('every phone platform gets a build for each new native version', () => {
  const wf = readFileSync(new URL('../.github/workflows/phone-update.yml', import.meta.url), 'utf8')
  const update = wf.indexOf('eas update --channel production --platform all')
  assert.ok(update > 0)
  for (const script of ['scripts/testflight-reach.mjs', 'scripts/play-reach.mjs']) {
    const at = wf.indexOf(`node ${script}`)
    assert.ok(at > update, `${script} runs after the update is published`)
  }
})
