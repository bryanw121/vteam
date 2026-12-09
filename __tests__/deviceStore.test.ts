import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * #625: the phone apps keep the feed and small reads in files, read synchronously, so they paint
 * a returning player's games before the server answers (the iPhone app waited every launch).
 */
const mockDisk = new Map<string, string>()
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }))
jest.mock('expo-file-system', () => ({
  Paths: { document: '/docs' },
  File: class {
    uri: string
    constructor(dir: string, name: string) { this.uri = `${dir}/${name}` }
    get exists() { return mockDisk.has(this.uri) }
    create() { mockDisk.set(this.uri, '') }
    delete() { mockDisk.delete(this.uri) }
    writeSync(v: string) { mockDisk.set(this.uri, v) }
    textSync() { return mockDisk.get(this.uri) ?? '' }
  },
}))

import { __resetDeviceStore, deviceStore, MAX_FILE_BYTES, WRITE_EVERY_MS } from '../lib/deviceStore'
import { readFeedSnapshot, writeFeedSnapshot, clearFeedSnapshot } from '../utils/feedSnapshot'

beforeEach(() => {
  mockDisk.clear()
  __resetDeviceStore()
  jest.useFakeTimers()
})
afterEach(() => jest.useRealTimers())

test('reads back what it wrote, from a file per key', () => {
  const s = deviceStore()!
  s.setItem('vteam.x', 'hello')
  expect(s.getItem('vteam.x')).toBe('hello')
  expect([...mockDisk.keys()]).toEqual(['/docs/vteam-snap-vteam.x.json'])
})

test('writes are coalesced: at most one every few seconds, the latest wins', () => {
  const s = deviceStore()!
  s.setItem('k', 'a')
  s.setItem('k', 'b')
  s.setItem('k', 'c')
  expect(mockDisk.get('/docs/vteam-snap-k.json')).toBe('a')
  expect(s.getItem('k')).toBe('c')
  jest.advanceTimersByTime(WRITE_EVERY_MS)
  expect(mockDisk.get('/docs/vteam-snap-k.json')).toBe('c')
})

test('a remove cancels a pending write (sign-out never lets an old copy land after it)', () => {
  const s = deviceStore()!
  s.setItem('k', 'a')
  s.setItem('k', 'b')
  s.removeItem('k')
  jest.advanceTimersByTime(WRITE_EVERY_MS * 2)
  expect(mockDisk.has('/docs/vteam-snap-k.json')).toBe(false)
  expect(s.getItem('k')).toBeNull()
})

test('a copy over the size cap is not kept', () => {
  const s = deviceStore()!
  s.setItem('k', 'x'.repeat(MAX_FILE_BYTES + 1))
  expect(mockDisk.has('/docs/vteam-snap-k.json')).toBe(false)
})

test('the feed snapshot is kept and read on the phone apps', () => {
  writeFeedSnapshot('u1', { '2026-12': [] })
  expect(readFeedSnapshot()).toMatchObject({ owner: 'u1', months: { '2026-12': [] } })
  clearFeedSnapshot()
  expect(readFeedSnapshot()).toBeNull()
})

test('neither snapshot is web-only any more', () => {
  for (const f of ['utils/feedSnapshot.ts', 'lib/querySnapshot.ts']) {
    const src = readFileSync(join(__dirname, '..', f), 'utf8')
    expect(src).not.toMatch(/Platform\.OS !== 'web'/)
    expect(src).toMatch(/deviceStore\(\)/)
  }
})
