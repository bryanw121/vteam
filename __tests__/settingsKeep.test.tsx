import React, { useEffect } from 'react'
import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache, getQueryData } from '../lib/query'
import { mergeSettings, revertSettings } from '../hooks/settings/rules'
import { userSettingsKey } from '../hooks/settings/store'
import { useHiddenFeed } from '../hooks/useHiddenFeed'
import { useSavedFeedFilters } from '../hooks/useSavedFeedFilters'
import { markBannerSeenOnAccount, useUserSettings } from '../hooks/useUserSettings'
import { withSavedFilter } from '../utils/savedFeedFilters'
import type { HiddenFeedEntry, SavedFeedFilter, UserSettings } from '../types'

/**
 * Settings you saved never vanish (#729). On Dec 16 2026 hiding a game dropped the saved filters from
 * the cached row (each change rebuilt the row naming its columns, and none named the newest one), and
 * saving a filter next deleted them on the server. Every change must keep every other column, on
 * screen and in what is sent, and a list is never written before it has been read.
 */

jest.mock('../lib/sentry', () => ({ Sentry: { captureException: jest.fn() } }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../utils/notify', () => ({ notifyError: jest.fn() }))
jest.mock('../lib/toast', () => ({ toast: { error: jest.fn(), show: jest.fn() } }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1', isGuest: false, loading: false }) }))
const mockFetch = jest.fn()
const mockSave = jest.fn()
jest.mock('../hooks/settings/api', () => ({ fetchSettings: (u: string) => mockFetch(u), saveUserSettings: (u: string, p: unknown) => mockSave(u, p) }))

const { notifyError } = jest.requireMock('../utils/notify') as { notifyError: jest.Mock }
const { toast } = jest.requireMock('../lib/toast') as { toast: { error: jest.Mock } }
const KEY = userSettingsKey('u1')
const hidden = (key: string): HiddenFeedEntry => ({ kind: 'venue', key, label: key })
const filter = (id: string, surface: 'sand' | 'grass' | 'indoor'): SavedFeedFilter => ({ id, name: id, notify: false, filters: { type: 'all', surface, hosts: [], within: 'any' } })

/** Every column filled. Typed Required: a column added to UserSettings doesn't compile until it is here. */
const FULL: Required<UserSettings> = {
  user_id: 'u1', home_city_id: 'c1', home_city: { id: 'c1' } as UserSettings['home_city'], seen_banners: ['a'],
  reminder_lead_minutes: 120, reminder_leads: [120], game_alerts: { on: true } as unknown as Required<UserSettings>['game_alerts'],
  notification_prefs: { push: { kudos: false }, in_app: {} } as unknown as UserSettings['notification_prefs'] & object,
  hidden_feed: [hidden('v1')], saved_feed_filters: [filter('f1', 'sand')],
}

beforeEach(() => {
  __resetQueryCache()
  jest.clearAllMocks()
  mockFetch.mockReset().mockResolvedValue(FULL)
  mockSave.mockReset().mockResolvedValue(undefined)
})

function hookOf<T>(use: () => T): { current: T } {
  const ref = { current: undefined as unknown as T }
  function Harness() {
    const v = use()
    ref.current = v
    useEffect(() => { ref.current = v })
    return null
  }
  render(<Harness />)
  return ref
}
const all = () => hookOf(() => ({ settings: useUserSettings(), hidden: useHiddenFeed(), saved: useSavedFeedFilters() }))
const settle = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve() })
const row = () => getQueryData<UserSettings | null>(KEY)
const sent = () => mockSave.mock.calls.map(c => c[1])

type All = ReturnType<typeof all>['current']
const CHANGES: [string, (h: All) => unknown, (keyof UserSettings)[]][] = [
  ['home city', h => h.settings.setHomeCity(null), ['home_city', 'home_city_id']],
  ['reminders', h => h.settings.setReminderLeads([60] as never), ['reminder_leads', 'reminder_lead_minutes']],
  ['game alerts', h => h.settings.setGameAlerts({ on: false } as never), ['game_alerts']],
  ['hide', h => h.hidden.hide(hidden('v2')), ['hidden_feed']],
  ['unhide', h => h.hidden.unhide(hidden('v1')), ['hidden_feed']],
  ['save a filter', h => h.saved.write(l => withSavedFilter(l, filter('f2', 'grass'))), ['saved_feed_filters']],
  ['a banner seen', () => markBannerSeenOnAccount('u1', 'b'), ['seen_banners']],
]

describe('every change keeps every other column', () => {
  it.each(CHANGES)('%s', async (_name, change, own) => {
    const h = all()
    await settle()
    await act(async () => { await change(h.current) })
    await settle()
    const now = row() as UserSettings
    for (const column of Object.keys(FULL) as (keyof UserSettings)[]) {
      if (own.includes(column)) expect(now[column]).not.toEqual(FULL[column])
      else expect(now[column]).toEqual(FULL[column])
    }
    expect(mockSave).toHaveBeenCalledTimes(1)
  })

  it.each(CHANGES.filter(([n]) => n !== 'a banner seen'))('%s: a refused save puts back exactly the row it was', async (_name, change) => {
    const h = all()
    await settle()
    mockSave.mockRejectedValue(new Error('nope'))
    await act(async () => { await change(h.current) })
    await settle()
    expect(row()).toEqual(FULL)
    expect(notifyError.mock.calls.length + toast.error.mock.calls.length).toBe(1)
  })
})

describe('the three ways settings got lost on Dec 16 2026', () => {
  it('hide a game, then save a filter: the first filter is still sent', async () => {
    const h = all()
    await settle()
    await act(async () => { h.current.hidden.hide(hidden('v2')) })
    expect(h.current.saved.list.map(f => f.id)).toEqual(['f1'])
    await act(async () => { h.current.saved.write(l => withSavedFilter(l, filter('f2', 'grass'))) })
    await settle()
    expect(sent()[1].saved_feed_filters.map((f: SavedFeedFilter) => f.id)).toEqual(['f1', 'f2'])
  })

  it('no settings row yet: the first filter shows at once, and the second keeps it', async () => {
    mockFetch.mockResolvedValue(null)
    const h = all()
    await settle()
    act(() => { h.current.saved.write(l => withSavedFilter(l, filter('f1', 'sand'))) })
    await settle()
    expect(h.current.saved.list.map(f => f.id)).toEqual(['f1'])
    act(() => { h.current.saved.write(l => withSavedFilter(l, filter('f2', 'grass'))) })
    await settle()
    expect(sent()[1].saved_feed_filters.map((f: SavedFeedFilter) => f.id)).toEqual(['f1', 'f2'])
  })

  it('hide before the row has loaded: it is read first, so nothing hidden earlier is lost', async () => {
    let arrive: (v: UserSettings) => void = () => {}
    mockFetch.mockReturnValue(new Promise(r => { arrive = r }))
    const h = all()
    await act(async () => { h.current.hidden.hide(hidden('v2')) })
    expect(mockSave).not.toHaveBeenCalled()
    await act(async () => { arrive(FULL) })
    await settle()
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(sent()).toEqual([{ hidden_feed: [hidden('v2'), hidden('v1')] }])
  })

  it('and if it cannot be read, nothing is written and the player is told', async () => {
    mockFetch.mockRejectedValue(new Error('offline'))
    const h = all()
    await act(async () => { h.current.hidden.hide(hidden('v2')) })
    await settle()
    expect(mockSave).not.toHaveBeenCalled()
    expect(notifyError).toHaveBeenCalledWith("Couldn't update what's hidden", expect.any(String))
  })
})

it('two quick changes both land, saved one after the other', async () => {
  const h = all()
  await settle()
  let first: () => void = () => {}
  mockSave.mockReturnValueOnce(new Promise<void>(r => { first = r }))
  await act(async () => { h.current.hidden.hide(hidden('v2')); h.current.hidden.hide(hidden('v3')) })
  expect(h.current.hidden.entries.map(e => e.key)).toEqual(['v3', 'v2', 'v1'])
  expect(mockSave).toHaveBeenCalledTimes(1)
  await act(async () => { first() })
  await settle()
  expect(sent()[1].hidden_feed.map((e: HiddenFeedEntry) => e.key)).toEqual(['v3', 'v2', 'v1'])
})

it('the undo of a failed change leaves later ones alone', () => {
  const patch = { hidden_feed: [hidden('v2')] }
  const shown = mergeSettings(FULL, 'u1', patch)
  const later = mergeSettings(shown, 'u1', { seen_banners: ['a', 'b'] })
  expect(revertSettings(later, FULL, patch)).toEqual({ ...FULL, seen_banners: ['a', 'b'] })
  const same = mergeSettings(shown, 'u1', { hidden_feed: [hidden('v3'), hidden('v2')] })
  expect(revertSettings(same, FULL, patch)).toEqual(same)
})

it('only hooks/settings changes the cached settings row', () => {
  const root = join(__dirname, '..')
  const files = (d: string): string[] => readdirSync(join(root, d)).flatMap(n => {
    const p = `${d}/${n}`
    return statSync(join(root, p)).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []
  })
  const offenders = ['app', 'components', 'contexts', 'hooks', 'lib', 'utils'].flatMap(files)
    .filter(f => !f.startsWith('hooks/settings/'))
    .filter(f => {
      const src = readFileSync(join(root, f), 'utf8')
      return /setQueryData<UserSettings/.test(src) || /setQueryData[^\n]*(userSettingsKey|settingsKey)/.test(src) || /from\('user_settings'\)/.test(src) && f !== 'hooks/profile/api.ts'
    })
  expect(offenders).toEqual([])
})
