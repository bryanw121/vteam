import { countedProgramIds, freeAgentCountMap, openAnywayUrl, outsideSessionLookup, sheetRefreshMs } from '../hooks/programs/rules'
import type { ExternalSession } from '../types'

/** The rules for volleyball outside vteam as plain functions (refactor 10/12): outputs and edge cases. */

const NOW = Date.parse('2026-12-20T18:00:00Z')
const s = (starts_at: string, ends_at: string | null = null) => ({ id: 's', starts_at, ends_at }) as ExternalSession
const look = (data: ExternalSession | null | undefined, settled = true) => outsideSessionLookup('s', null, { data, settled }, NOW)

describe('what a session link shows', () => {
  const on = s('2026-12-20T17:00:00Z', '2026-12-20T19:00:00Z')
  it('nothing without an id, and the feed\'s own copy first', () => {
    expect(outsideSessionLookup('', on, { data: on, settled: true }, NOW)).toEqual({ session: null, loading: false, missing: false })
    expect(outsideSessionLookup('s', on, { data: undefined, settled: false }, NOW)).toEqual({ session: on, loading: false, missing: false })
  })
  it('waits for the read, then shows it or says it is missing', () => {
    expect(look(undefined, false)).toEqual({ session: null, loading: true, missing: false })
    expect(look(on)).toEqual({ session: on, loading: false, missing: false })
    expect([look(null).missing, look(undefined).missing]).toEqual([true, true])
  })
  it('is over at its end, or at its start when it has none', () => {
    expect(look(s('2026-12-20T15:00:00Z', '2026-12-20T18:00:00Z')).missing).toBe(true)
    expect(look(s('2026-12-20T18:00:00Z')).missing).toBe(true)
    expect(look(s('2026-12-20T18:00:01Z')).missing).toBe(false)
  })
})

it('"open anyway" uses a moved session\'s new link only when it has one', () => {
  const changed = (signupUrl: string | null) => ({ action: 'confirm', kind: 'changed', startsAt: null, endsAt: null, signupUrl }) as never
  expect([openAnywayUrl(null, 'a'), openAnywayUrl(changed('b'), 'a'), openAnywayUrl(changed(null), 'a'), openAnywayUrl({ action: 'confirm', kind: 'gone' }, 'a'), openAnywayUrl(null, null)])
    .toEqual(['a', 'b', 'a', 'a', null])
})

it('counts each program once, in one order, without touching the list it was given', () => {
  const given = ['b', 'a', 'b']
  expect(countedProgramIds(given)).toEqual(['a', 'b'])
  expect(given).toEqual(['b', 'a', 'b'])
  expect([...freeAgentCountMap([{ program_id: 'a', n: 2 }, { program_id: 'b', n: 0 }])]).toEqual([['a', 2], ['b', 0]])
})

it('asks a Sheet again at its own pace, never faster than every 30 s', () => {
  expect([undefined, null, 0, 10, 30, 90].map(sheetRefreshMs)).toEqual([30_000, 30_000, 30_000, 30_000, 30_000, 90_000])
})
