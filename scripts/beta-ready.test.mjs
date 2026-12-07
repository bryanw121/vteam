import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextStreak, probeHealthy, slowVerdict, HEALTHY_IN_A_ROW } from './beta-ready.mjs'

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

test('after a failure: says beta was slow when most probes were (#577)', () => {
  const quick = [{ status: 200, ms: 200 }, { status: 200, ms: 400 }]
  const slow = [{ status: 200, ms: 200 }, { status: 200, ms: 7000 }]
  const down = [{ status: 0, ms: 15000 }, { status: 503, ms: 100 }]
  assert.equal(slowVerdict([quick, quick, quick]).slow, false)
  assert.match(slowVerdict([quick, quick, quick]).line, /probably real/)
  assert.equal(slowVerdict([slow, quick, slow]).slow, true)
  assert.match(slowVerdict([slow, slow, quick]).line, /7000 ms/)
  assert.match(slowVerdict([down, down, quick]).line, /some requests failed/)
})
