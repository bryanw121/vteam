import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextStep, newestEasBuild } from './testflight-friends-lib.mjs'

const eas = { id: 'b7', buildNumber: '7' }

test('a build that never reached App Store Connect is uploaded (Dec 5 2026: build 7 sat on Expo)', () => {
  assert.equal(nextStep(eas, null, { inGroup: false, reviewSubmitted: false }).action, 'upload')
})

test('waits while Apple processes it', () => {
  assert.equal(nextStep(eas, { id: 'a', processingState: 'PROCESSING' }, { inGroup: false, reviewSubmitted: false }).action, 'wait')
})

test('a processed build goes to the testers once, then nothing', () => {
  const asc = { id: 'a', processingState: 'VALID' }
  assert.equal(nextStep(eas, asc, { inGroup: false, reviewSubmitted: false }).action, 'distribute')
  assert.equal(nextStep(eas, asc, { inGroup: true, reviewSubmitted: false }).action, 'distribute')
  assert.equal(nextStep(eas, asc, { inGroup: true, reviewSubmitted: true }).action, 'none')
})

test('a failed or expired build is left alone', () => {
  assert.equal(nextStep(eas, { id: 'a', processingState: 'INVALID' }, { inGroup: false, reviewSubmitted: false }).action, 'none')
})

test('no build on Expo does nothing', () => {
  assert.equal(nextStep(null, null, { inGroup: false, reviewSubmitted: false }).action, 'none')
})

test('newestEasBuild picks the newest finished build', () => {
  const list = [
    { id: 'x', status: 'ERRORED', appBuildVersion: '9', createdAt: '2026-12-05T10:00:00Z' },
    { id: 'b5', status: 'FINISHED', appBuildVersion: '5', createdAt: '2026-12-04T20:00:00Z' },
    { id: 'b7', status: 'FINISHED', appBuildVersion: '7', createdAt: '2026-12-05T05:16:00Z' },
  ]
  assert.deepEqual(newestEasBuild(list), { id: 'b7', buildNumber: '7' })
  assert.equal(newestEasBuild([]), null)
})
