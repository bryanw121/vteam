import { readFileSync } from 'fs'
import { mergeOfflineGames, OFFLINE_AFTER_MS, OFFLINE_AHEAD_MS, OFFLINE_MAX_CHARS, isMyGame, packOfflineGames, usableOfflineGames } from '../utils/offlineGames'
import { clearOfflineGames } from '../lib/offlineGamesClear'
import { forgetOfflineGame, offlineGame, offlineGames, saveOfflineGames } from '../lib/offlineGames'
import { MAX_FILE_BYTES } from '../lib/deviceStore'
import type { EventWithDetails, OfflineGame } from '../types'

// #556: the viewer's games open with no signal, from a copy that is theirs, recent and bounded.
const mockMemory = new Map<string, string>()
jest.mock('../lib/deviceStore', () => ({
  ...jest.requireActual('../lib/deviceStore'),
  deviceStore: () => ({
    getItem: (k: string) => mockMemory.get(k) ?? null,
    setItem: (k: string, v: string) => { mockMemory.set(k, v) },
    removeItem: (k: string) => { mockMemory.delete(k) },
  }),
}))

const NOW = Date.parse('2030-01-10T12:00:00Z')
const HOUR = 3_600_000
const iso = (ms: number) => new Date(ms).toISOString()
function game(id: string, startsIn: number, attendees: { user_id: string; status: string }[] = [{ user_id: 'me', status: 'attending' }], extra = ''): OfflineGame {
  const event = { id, created_by: 'host', title: id + extra, event_date: iso(NOW + startsIn), duration_minutes: 120, event_attendees: attendees } as unknown as EventWithDetails
  return { savedAt: NOW - HOUR, event, guests: [], cohosts: [] }
}

beforeEach(() => mockMemory.clear())

describe('which games are kept', () => {
  it.each([
    ['attending', true], ['waitlisted', true], ['requested', true], ['denied', false],
  ])('a %s player: %s', (status, mine) => {
    expect(isMyGame(game('a', HOUR, [{ user_id: 'me', status }]).event, [], 'me')).toBe(mine)
  })
  it('the host and co-hosts, not a stranger', () => {
    const e = game('a', HOUR, []).event
    expect(isMyGame(e, [], 'host')).toBe(true)
    expect(isMyGame(e, [{ user_id: 'me' }], 'me')).toBe(true)
    expect(isMyGame(e, [], 'me')).toBe(false)
  })
  it('the next 14 days, soonest first, and a game just played', () => {
    const kept = mergeOfflineGames([game('late', OFFLINE_AHEAD_MS + HOUR), game('soon', 5 * HOUR), game('old', -OFFLINE_AFTER_MS - 3 * HOUR)], [game('next', HOUR), game('played', -4 * HOUR)], NOW)
    expect(kept.map(g => g.event.id)).toEqual(['played', 'next', 'soon'])
  })
  it('a fresh copy replaces the saved one', () => {
    const fresh = { ...game('a', HOUR), savedAt: NOW }
    expect(mergeOfflineGames([game('a', HOUR)], [fresh], NOW)).toEqual([fresh])
  })
})

describe('size', () => {
  it('never passes the limit, and drops the furthest games first', () => {
    const big = 'x'.repeat(60_000)
    const games = [1, 2, 3, 4, 5, 6].map(n => game(`g${n}`, n * HOUR, undefined, big))
    const json = packOfflineGames('me', games)
    expect(json.length).toBeLessThanOrEqual(OFFLINE_MAX_CHARS)
    expect(usableOfflineGames(JSON.parse(json), 'me')!.games.map(g => g.event.id)).toEqual(['g1', 'g2', 'g3', 'g4'])
  })
  it('fits what the phones keep per file (a bigger file is silently not saved)', () => {
    expect(OFFLINE_MAX_CHARS).toBeLessThan(MAX_FILE_BYTES)
  })
})

describe('the copy on the device', () => {
  it('is only ever read by its owner', () => {
    saveOfflineGames('me', [game('a', HOUR)], NOW)
    expect(offlineGame('me', 'a')?.event.title).toBe('a')
    expect(offlineGames('someone-else')).toEqual([])
    saveOfflineGames('someone-else', [game('b', HOUR)], NOW)
    expect(offlineGames('me')).toEqual([])
  })
  it('forgets a game the viewer left, and everything on clear', () => {
    saveOfflineGames('me', [game('a', HOUR), game('b', 2 * HOUR)], NOW)
    forgetOfflineGame('me', 'a')
    expect(offlineGames('me').map(g => g.event.id)).toEqual(['b'])
    clearOfflineGames()
    expect(mockMemory.size).toBe(0)
  })
  it('a damaged copy reads as nothing', () => {
    mockMemory.set('vteam.offlineGames', '{"v":1,"owner":"me","games":[null,{"savedAt":1}]}')
    expect(offlineGames('me')).toEqual([])
    mockMemory.set('vteam.offlineGames', 'not json')
    expect(offlineGames('me')).toEqual([])
  })
})

// Anything kept on the device goes when the viewer signs out and after a crash.
describe('every device copy is cleared', () => {
  it('on sign-out and after a crash', () => {
    expect(readFileSync('hooks/useCacheUserScope.ts', 'utf8')).toMatch(/clearOfflineGames\(\)/)
    expect(readFileSync('lib/crashRecovery.ts', 'utf8')).toMatch(/clearOfflineGames\(\)/)
  })
})
