import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextStreak, probeHealthy, readSamples, slowVerdict, HEALTHY_IN_A_ROW } from './beta-ready.mjs'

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

test('after a failure: one failed or slow probe is never "answered quickly" (runs 50905934016, 50910277145)', () => {
  const quick = [{ status: 200, ms: 200 }, { status: 200, ms: 400 }]
  const slow = [{ status: 200, ms: 200 }, { status: 200, ms: 7000 }]
  const failing = [{ status: 200, ms: 90 }, { status: 500, ms: 80 }]
  // Dec 21 2026: this input printed "answered quickly ... (Infinity ms at worst)".
  for (const probes of [[failing, quick, quick], [quick, failing, quick], [quick, quick, slow]]) {
    const v = slowVerdict(probes)
    assert.equal(v.slow, true)
    assert.doesNotMatch(v.line, /quickly|probably real|Infinity/)
  }
  assert.match(slowVerdict([failing, quick, quick]).line, /1 requests failed/)
})

test('a stall during the shard counts, however quick beta is afterwards', () => {
  const quick = [{ status: 200, ms: 200 }]
  assert.match(slowVerdict([quick, quick, quick], [quick, [{ status: 200, ms: 14000 }], quick]).line, /while this shard ran/)
  assert.match(slowVerdict([quick], [quick, quick]).line, /probably real/)
  assert.doesNotMatch(slowVerdict([quick, quick, quick]).line, /probably real/)
})

test('a samples file whose last line was cut off still reads', () => {
  assert.deepEqual(readSamples('[{"status":200,"ms":9}]\n[{"status":0,"ms":15000}]\n[{"sta'), [[{ status: 200, ms: 9 }], [{ status: 0, ms: 15000 }]])
})
