import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { runRoundTrip } from './migration-roundtrip.mjs'

describe('migration-roundtrip (#150)', () => {
  it('passes when up -> down -> up restores baseline and matches first up', async () => {
    const state = { 'table:events': 'aaa' }
    const res = await runRoundTrip(
      [
        {
          name: '20261129_add_fn.sql',
          upSql: 'UP_1',
          downSql: 'DOWN_1',
        },
      ],
      {
        execSql: async sql => {
          if (sql === 'UP_1') state['fn:foo'] = 'bbb'
          if (sql === 'DOWN_1') delete state['fn:foo']
        },
        fingerprint: async () => ({ ...state }),
      },
    )
    assert.equal(res.ok, true)
    assert.equal(res.checked, 1)
    assert.deepEqual(res.failures, [])
  })

  it('fails and names the differing key when .down.sql leaves an object behind', async () => {
    const state = { 'table:events': 'aaa' }
    const res = await runRoundTrip(
      [
        {
          name: '20261129_bad_down.sql',
          upSql: 'UP_BAD',
          downSql: 'DOWN_NOOP',
        },
      ],
      {
        execSql: async sql => {
          if (sql === 'UP_BAD') state['fn:leaked'] = 'ccc'
        },
        fingerprint: async () => ({ ...state }),
      },
    )
    assert.equal(res.ok, false)
    assert.equal(res.failures.length, 1)
    assert.equal(res.failures[0].step, 'down')
    assert.match(res.failures[0].message, /fn:leaked/)
  })

  it('fails when the second up differs from the first up', async () => {
    const state = { 'table:events': 'aaa' }
    let upCount = 0
    const res = await runRoundTrip(
      [
        {
          name: '20261129_nondeterministic.sql',
          upSql: 'UP_NONDET',
          downSql: 'DOWN_CLEAN',
        },
      ],
      {
        execSql: async sql => {
          if (sql === 'UP_NONDET') {
            upCount += 1
            state['fn:x'] = upCount === 1 ? 'v1' : 'v2'
          }
          if (sql === 'DOWN_CLEAN') delete state['fn:x']
        },
        fingerprint: async () => ({ ...state }),
      },
    )
    assert.equal(res.ok, false)
    assert.equal(res.failures[0].step, 'up-2')
    assert.match(res.failures[0].message, /fn:x/)
  })
})
