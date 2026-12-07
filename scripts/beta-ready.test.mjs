import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextStreak, probeHealthy, HEALTHY_IN_A_ROW } from './beta-ready.mjs'

test('a probe is healthy only when every request answers 2xx quickly', () => {
  assert.equal(probeHealthy([{ status: 200, ms: 300 }, { status: 200, ms: 900 }]), true)
  assert.equal(probeHealthy([{ status: 200, ms: 300 }, { status: 200, ms: 5000 }]), false)
  assert.equal(probeHealthy([{ status: 503, ms: 100 }]), false)
  assert.equal(probeHealthy([{ status: 0, ms: 15000 }]), false)
  assert.equal(probeHealthy([]), false)
})

test('needs several quick answers in a row; one slow answer starts over', () => {
  let s = { streak: 0, ready: false }
  for (let i = 0; i < HEALTHY_IN_A_ROW - 1; i++) s = nextStreak(s.streak, true)
  assert.equal(s.ready, false)
  s = nextStreak(s.streak, false)
  assert.equal(s.streak, 0)
  for (let i = 0; i < HEALTHY_IN_A_ROW; i++) s = nextStreak(s.streak, true)
  assert.equal(s.ready, true)
})
