/**
 * Phone apps move onto a new over-the-air update when they come back after a
 * while (Dec 5 2026). expo-updates only runs a downloaded update on the next
 * launch, so the first open after each update showed the previous code
 * (TestFlight build 8 drew the Events title in the system font until reopened).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AppState, Keyboard } from 'react-native'

type Listener = (s: string) => void
let mockListener: Listener | null = null
let mockFocused: unknown = null

jest.mock('../lib/analytics', () => ({ track: jest.fn(), flush: jest.fn(() => Promise.resolve()), currentScreen: () => '/' }))

const mockUpdates = {
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(() => Promise.resolve()),
}
jest.mock('expo-updates', () => mockUpdates)

const MIN = 60_000

function load() {
  let mod: typeof import('../lib/staleBuild') | undefined
  jest.isolateModules(() => { mod = require('../lib/staleBuild') })
  return mod!
}

async function settle() {
  for (let i = 0; i < 10; i++) await Promise.resolve()
  jest.advanceTimersByTime(1000)
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

describe('native: a newer update is applied when the app comes back', () => {
  beforeEach(() => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: Listener) => { mockListener = fn; return { remove: () => { mockListener = null } } }) as never)
    jest.spyOn(Keyboard, 'isVisible').mockImplementation(() => mockFocused !== null)
    jest.useFakeTimers()
    jest.setSystemTime(new Date('2026-12-05T20:00:00Z'))
    mockListener = null
    mockFocused = null
    mockUpdates.checkForUpdateAsync.mockReset().mockResolvedValue({ isAvailable: true })
    mockUpdates.fetchUpdateAsync.mockReset().mockResolvedValue({ isNew: true })
    mockUpdates.reloadAsync.mockClear()
  })
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks() })

  async function awayFor(ms: number) {
    mockListener!('background')
    jest.setSystemTime(Date.now() + ms)
    mockListener!('active')
    await settle()
  }

  it('reloads into the new update after 10+ minutes away', async () => {
    const stop = load().startStaleBuildWatch()
    await awayFor(11 * MIN)
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1)
    stop()
  })

  it('does not check or reload after a short trip away', async () => {
    const stop = load().startStaleBuildWatch()
    await awayFor(2 * MIN)
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled()
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled()
    stop()
  })

  it('does not reload when there is no newer update', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: false })
    const stop = load().startStaleBuildWatch()
    await awayFor(11 * MIN)
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled()
    stop()
  })

  it('never reloads while the keyboard is up', async () => {
    mockFocused = {}
    const stop = load().startStaleBuildWatch()
    await awayFor(11 * MIN)
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled()
    stop()
  })

  it('never reloads over a half-filled form with the keyboard down (Dec 21 2026)', async () => {
    let form: typeof import('../lib/unsavedForm') | undefined
    let build: typeof import('../lib/staleBuild') | undefined
    jest.isolateModules(() => { form = require('../lib/unsavedForm'); build = require('../lib/staleBuild') })
    const stop = build!.startStaleBuildWatch()
    form!.setUnsavedForm('host', true)
    await awayFor(11 * MIN)
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled()
    // Saved or discarded: the next return may restart.
    form!.setUnsavedForm('host', false)
    await awayFor(11 * MIN)
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1)
    stop()
  })

  it('measures only the latest trip to the background, never time since launch', async () => {
    const stop = load().startStaleBuildWatch()
    // 20 minutes in use, a system dialog (inactive), then a 1-minute trip away
    jest.setSystemTime(Date.now() + 20 * MIN)
    mockListener!('inactive')
    mockListener!('active')
    await awayFor(1 * MIN)
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled()
    // an earlier long trip doesn't carry over to the next short one
    await awayFor(11 * MIN)
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1)
    mockUpdates.checkForUpdateAsync.mockClear()
    await awayFor(1 * MIN)
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled()
    stop()
  })

  it('the state the app starts in is not a trip away (Android reports it as unknown)', async () => {
    const stop = load().startStaleBuildWatch()
    jest.setSystemTime(Date.now() + 20 * MIN)
    await awayFor(1 * MIN)
    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled()
    stop()
  })

  it('a failed check is quiet', async () => {
    mockUpdates.checkForUpdateAsync.mockRejectedValue(new Error('offline'))
    const stop = load().startStaleBuildWatch()
    await awayFor(11 * MIN)
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled()
    stop()
  })

  it('the root layout starts the watch, and launch never waits for an update', () => {
    const layout = readFileSync(join(__dirname, '..', 'app', '_layout.tsx'), 'utf8')
    expect(layout).toMatch(/startStaleBuildWatch\(\)/)
    const app = JSON.parse(readFileSync(join(__dirname, '..', 'app.json'), 'utf8'))
    expect(app.expo.updates.checkAutomatically).toBe('ON_LOAD')
    expect(app.expo.updates.fallbackToCacheTimeout).toBe(0)
  })
})
