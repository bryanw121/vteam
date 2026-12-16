import React, { useEffect } from 'react'
import { readFileSync } from 'fs'
import { join } from 'path'
import ts from 'typescript'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache, getQueryData, setQueryData } from '../lib/query'
import { inboxKey, unreadKey } from '../hooks/notifications/api'
import { useNotifications } from '../hooks/useNotifications'
import { fetchSettings } from '../hooks/settings/api'
import { userSettingsKey } from '../hooks/settings/store'
import { markBannerSeenOnAccount, useUserSettings } from '../hooks/useUserSettings'
import type { GameAlertPrefs, MajorCity, Notification, Page, UserSettings } from '../types'

/**
 * Characterization tests for every notifications Supabase call (refactor 6/12,
 * ideas/refactor-plan.md): the inbox, marking read, the private settings row (reminders, game
 * alerts, home city, banners seen) and push tokens on phones and browsers. The exact chain each
 * one sends and what happens on a `{ error }`, pinned before the calls move into
 * hooks/notifications and hooks/settings api.ts. The move must keep every assertion unchanged.
 */

jest.mock('expo-router', () => ({ useFocusEffect: () => {} }))
jest.mock('../lib/sentry', () => ({ Sentry: { captureException: jest.fn() } }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/sessionUser', () => ({ getSessionUser: jest.fn() }))
jest.mock('../lib/appBadge', () => ({ clearReadPushes: jest.fn(() => Promise.resolve()) }))
jest.mock('../lib/env', () => ({ env: { vapidPublicKey: 'BAEC' } }))
jest.mock('../utils/notify', () => ({ notifyError: jest.fn() }))
jest.mock('../hooks/useConversations', () => ({ isConversationOpen: () => false }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1', isGuest: false, loading: false }) }))
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { eas: { projectId: 'proj' } } } } }))
jest.mock('expo-device', () => ({ isDevice: true }))
const mockN = {
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  setBadgeCountAsync: jest.fn(),
  dismissAllNotificationsAsync: jest.fn(),
}
jest.mock('expo-notifications', () => mockN)

type Result = { data?: unknown; error?: { message: string; code?: string } | null; count?: number | null }
let mockCalls: string[]
/** Answers by table or RPC name, in order; anything else gets `{ data: null, error: null }`. */
let mockQueued: Record<string, Result[]>
const mockTake = (name: string): Result => (mockQueued[name] ?? []).shift() ?? { data: null, error: null }

function mockChain(table: string): unknown {
  const proxy: unknown = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') {
        return (resolve: (v: Result) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(mockTake(table)).then(resolve, reject)
      }
      return (...args: unknown[]) => {
        mockCalls.push(`${table}.${prop}(${args.map(a => JSON.stringify(a)).join(', ')})`)
        return proxy
      }
    },
  })
  return proxy
}

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => mockChain(table),
    rpc: (name: string, args: unknown) => {
      mockCalls.push(`rpc:${name}(${JSON.stringify(args) ?? ''})`)
      return Promise.resolve(mockTake(name))
    },
  },
}))

const { track } = jest.requireMock('../lib/analytics') as { track: jest.Mock }
const { getSessionUser } = jest.requireMock('../lib/sessionUser') as { getSessionUser: jest.Mock }
const { notifyError } = jest.requireMock('../utils/notify') as { notifyError: jest.Mock }
const { clearReadPushes } = jest.requireMock('../lib/appBadge') as { clearReadPushes: jest.Mock }
const ERR = { message: 'nope', code: '42501' }

beforeEach(() => {
  __resetQueryCache()
  mockCalls = []
  mockQueued = {}
  jest.clearAllMocks()
  getSessionUser.mockResolvedValue({ id: 'u1' })
  mockN.getPermissionsAsync.mockResolvedValue({ status: 'granted' })
  mockN.requestPermissionsAsync.mockResolvedValue({ status: 'granted' })
  mockN.getExpoPushTokenAsync.mockResolvedValue({ data: 'ExponentPushToken[a]' })
})

/** Renders a hook once and hands back its latest value. */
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
const settle = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve() })
const callsOn = (name: string) => mockCalls.filter(c => c.startsWith(`${name}.`) || c.startsWith(`rpc:${name}(`))
/** ISO times that depend on the clock, blanked. */
const noTimes = (calls: string[]) => calls.map(c => c.replace(/"\d{4}-\d\d-\d\dT[\d:.]+Z"/g, '"<now>"'))

const note = (id: string, read_at: string | null = null) => ({
  id, user_id: 'u1', notification_type: 'event_comment', title: id, body: '', data: {}, read_at,
  created_at: '2030-01-01T00:00:00Z', last_activity_at: '2030-01-01T00:00:00Z',
}) as unknown as Notification

describe('marking notifications read', () => {
  const LIST = inboxKey('u1') as string
  const COUNT = unreadKey('u1') as string
  const readAts = () => getQueryData<Page<Notification>>(LIST)?.items.map(n => !!n.read_at)
  const seed = () => {
    setQueryData<Page<Notification>>(LIST, { items: [note('n1'), note('n2'), note('n3', 'x')], next: null })
    setQueryData(COUNT, 5)
  }

  it('reads the list and the count as before', async () => {
    const h = hookOf(() => useNotifications())
    await settle()
    expect(callsOn('notifications')).toEqual(expect.arrayContaining([
      'notifications.select("id, user_id, notification_type, title, body, data, read_at, created_at, last_activity_at")',
      'notifications.order("last_activity_at", {"ascending":false})', 'notifications.order("id", {"ascending":false})', 'notifications.limit(21)',
      'notifications.select("id", {"count":"exact","head":true})', 'notifications.is("read_at", null)',
    ]))
    expect(callsOn('notifications')).toHaveLength(6)
    expect(h.current.unreadCount).toBe(0)
  })

  it('a grouped row sends one call per id, at once, then asks the server for the count', async () => {
    seed()
    const h = hookOf(() => useNotifications())
    await settle()
    mockCalls = []
    mockQueued = { notifications: [{ count: 3, error: null }] }
    await act(async () => { await h.current.markRead('n1', ['n1', 'n2']) })
    await settle()
    expect(mockCalls).toEqual([
      'rpc:mark_notification_read({"p_notification_id":"n1"})',
      'rpc:mark_notification_read({"p_notification_id":"n2"})',
      'notifications.select("id", {"count":"exact","head":true})', 'notifications.is("read_at", null)',
    ])
    expect(readAts()).toEqual([true, true, true])
    expect(h.current.unreadCount).toBe(3)
    expect(clearReadPushes).toHaveBeenCalledWith({ notificationIds: new Set(['n1', 'n2']) })
  })

  it('one refused id puts both caches back and throws the server error', async () => {
    seed()
    const h = hookOf(() => useNotifications())
    await settle()
    mockQueued = { mark_notification_read: [{ data: null, error: null }, { data: null, error: ERR }] }
    let thrown: unknown
    await act(async () => { await h.current.markRead('n1', ['n1', 'n2']).catch((e: unknown) => { thrown = e }) })
    expect(thrown).toBe(ERR)
    expect(readAts()).toEqual([false, false, true])
    expect(getQueryData(COUNT)).toBe(5)
    expect(clearReadPushes).not.toHaveBeenCalled()
  })

  it('Read all is one call without arguments, and a failure is put back', async () => {
    seed()
    const h = hookOf(() => useNotifications())
    await settle()
    mockCalls = []
    await act(async () => { await h.current.markAllRead() })
    expect(mockCalls[0]).toBe('rpc:mark_all_notifications_read()')
    expect(readAts()).toEqual([true, true, true])
    expect(clearReadPushes).toHaveBeenCalledWith({ notificationIds: null })

    act(() => seed())
    mockQueued = { mark_all_notifications_read: [{ data: null, error: ERR }] }
    let thrown: unknown
    await act(async () => { await h.current.markAllRead().catch((e: unknown) => { thrown = e }) })
    expect(thrown).toBe(ERR)
    expect(readAts()).toEqual([false, false, true])
    expect(getQueryData(COUNT)).toBe(5)
  })
})

describe('the private settings row', () => {
  const KEY = userSettingsKey('u1')
  const SAVED = { user_id: 'u1', home_city_id: null, seen_banners: ['a'], reminder_lead_minutes: 120 } as unknown as UserSettings
  const ALERTS = { on: true } as unknown as GameAlertPrefs

  it('is read by user, parsed, null when missing, and throws a refusal', async () => {
    mockQueued = { user_settings: [{ data: { ...SAVED, hidden_feed: null, game_alerts: null, reminder_leads: null, saved_feed_filters: null } }, { data: null }, { error: ERR }] }
    const s = await fetchSettings('u1')
    expect(mockCalls).toEqual([
      'user_settings.select("user_id, home_city_id, seen_banners, reminder_lead_minutes, reminder_leads, hidden_feed, saved_feed_filters, game_alerts, notification_prefs, home_city:major_cities(id, display_name, city_name, admin_region, country_code)")',
      'user_settings.eq("user_id", "u1")', 'user_settings.maybeSingle()',
    ])
    expect(s).toMatchObject({ user_id: 'u1', seen_banners: ['a'], hidden_feed: [] })
    expect(s?.game_alerts).toBeTruthy()
    expect(await fetchSettings('u1')).toBeNull()
    await expect(fetchSettings('u1')).rejects.toBe(ERR)
  })

  const SAVES: [string, (h: ReturnType<typeof useUserSettings>) => Promise<unknown>, string, string][] = [
    ['home city', h => h.setHomeCity({ id: 'c1' } as MajorCity), '"home_city_id":"c1"', "Couldn't save your home city"],
    ['no home city', h => h.setHomeCity(null), '"home_city_id":null', "Couldn't save your home city"],
    ['reminders', h => h.setReminderLeads([60, 1440] as never), '"reminder_leads":[60,1440]', "Couldn't save your reminders"],
    ['game alerts', h => h.setGameAlerts(ALERTS), '"game_alerts":{"on":true}', "Couldn't save your game alerts"],
  ]
  it.each(SAVES)('%s: one upsert; a failure is put back and said', async (_n, save, column, message) => {
    setQueryData(KEY, SAVED)
    const h = hookOf(() => useUserSettings())
    await act(async () => { await save(h.current) })
    expect(noTimes(mockCalls)).toEqual([`user_settings.upsert({"user_id":"u1",${column},"updated_at":"<now>"}, {"onConflict":"user_id"})`])
    expect(notifyError).not.toHaveBeenCalled()

    act(() => setQueryData(KEY, SAVED))
    mockQueued = { user_settings: [{ error: ERR }] }
    await act(async () => { await Promise.resolve(save(h.current)).catch(() => {}) })
    expect(getQueryData(KEY)).toEqual(SAVED)
    expect(notifyError).toHaveBeenCalledWith(message, 'Check your connection and try again.')
  })

  it('a banner seen: the whole list once, never twice, and a failure only warns', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    setQueryData(KEY, SAVED)
    await markBannerSeenOnAccount('u1', 'a')
    expect(mockCalls).toEqual([])
    mockQueued = { user_settings: [{ error: ERR }] }
    await markBannerSeenOnAccount('u1', 'b')
    expect(noTimes(mockCalls)).toEqual(['user_settings.upsert({"user_id":"u1","seen_banners":["a","b"],"updated_at":"<now>"}, {"onConflict":"user_id"})'])
    expect(getQueryData<UserSettings>(KEY)?.seen_banners).toEqual(['a', 'b'])
    expect(warn).toHaveBeenCalledWith('[banners] could not save seen banner on account:', 'nope')
    warn.mockRestore()
  })
})

/**
 * jest can't run a real dynamic `import()`, so the push modules are compiled to CommonJS here
 * (import() becomes require) and run whole: fresh each time, as at app start.
 */
function pushModule(file: 'pushNotifications.ts' | 'pushNotifications.web.ts') {
  const js = ts.transpileModule(readFileSync(join(__dirname, '..', 'utils', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  const mod = { exports: {} as Record<string, (...a: never[]) => Promise<unknown>> }
  const req = (id: string) => require(id.startsWith('./') ? `../utils/${id.slice(2)}` : id)
  new Function('require', 'module', 'exports', js)(req, mod, mod.exports)
  return mod.exports
}

const pushSteps = () => track.mock.calls.filter(c => c[0] === 'push_setup').map(c => [c[1].step, c[1].outcome, c[1].reason])
jest.mock('../utils/pushSetupReason', () => ({
  ...jest.requireActual('../utils/pushSetupReason'),
  shouldNotePushSetup: () => true,
}))

describe('push tokens on a phone', () => {
  const UPSERT = 'push_tokens.upsert({"user_id":"u1","token":"ExponentPushToken[a]","platform":"ios","updated_at":"<now>"}, {"onConflict":"token"})'

  it('sign-in saves the token again, and turning push on saves it too', async () => {
    const push = pushModule('pushNotifications.ts')
    await push.registerPushToken()
    expect(noTimes(mockCalls)).toEqual([UPSERT])
    expect(await push.enablePush()).toBe('on')
    expect(noTimes(mockCalls)).toEqual([UPSERT, UPSERT])
    expect(pushSteps()).toEqual([['register', 'ok', ''], ['enable', 'ok', '']])
  })

  it('a refused save is recorded with its reason; the state stays what the phone said', async () => {
    const push = pushModule('pushNotifications.ts')
    mockQueued = { push_tokens: [{ error: ERR }, { error: ERR }] }
    await push.registerPushToken()
    expect(await push.enablePush()).toBe('on')
    expect(pushSteps()).toEqual([
      ['register', 'failed', expect.stringMatching(/^save_failed .*nope/)],
      ['enable', 'failed', expect.stringMatching(/^save_failed .*nope/)],
    ])
  })

  it('signed out: nothing is sent', async () => {
    getSessionUser.mockResolvedValue(null)
    await pushModule('pushNotifications.ts').registerPushToken()
    expect(mockCalls).toEqual([])
    expect(pushSteps()).toEqual([['register', 'failed', 'signed_out']])
  })

  it('signing out deletes the token, and a refused delete still clears the badge', async () => {
    mockQueued = { push_tokens: [{ error: ERR }] }
    await pushModule('pushNotifications.ts').forgetWebPushToken()
    expect(mockCalls).toEqual(['push_tokens.delete()', 'push_tokens.eq("token", "ExponentPushToken[a]")'])
    expect(mockN.setBadgeCountAsync).toHaveBeenCalledWith(0)
    expect(mockN.dismissAllNotificationsAsync).toHaveBeenCalledTimes(1)
  })
})

describe('push tokens in a browser', () => {
  const g = globalThis as unknown as Record<string, unknown>
  const before = { window: g.window, navigator: g.navigator, Notification: g.Notification }
  const unsubscribe = jest.fn()
  const set = (k: string, value: unknown) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
  beforeEach(() => {
    const sub = { endpoint: 'https://push/1', toJSON: () => ({ endpoint: 'https://push/1', keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: unsubscribe.mockResolvedValue(true) }
    const reg = { pushManager: { getSubscription: async () => sub } }
    const N = { permission: 'granted', requestPermission: async () => 'granted' }
    set('window', { PushManager: {}, Notification: N })
    set('navigator', { serviceWorker: { getRegistration: async () => reg, ready: Promise.resolve(reg) }, userAgent: '', maxTouchPoints: 0 })
    set('Notification', N)
  })
  afterEach(() => { for (const k of Object.keys(before) as (keyof typeof before)[]) set(k, before[k]) })
  const UPSERT = 'push_tokens.upsert({"user_id":"u1","token":"https://push/1","platform":"web","web_keys":{"p256dh":"p","auth":"a"},"updated_at":"<now>"}, {"onConflict":"token"})'

  it('turning on saves the subscription; a refused save asks again and records nothing', async () => {
    const push = pushModule('pushNotifications.web.ts')
    expect(await push.enableWebPush()).toBe('on')
    expect(noTimes(mockCalls)).toEqual([UPSERT])
    mockQueued = { push_tokens: [{ error: ERR }] }
    expect(await push.enableWebPush()).toBe('ask')
    expect(pushSteps()).toEqual([])
  })

  it('sign-in saves it again, quietly when refused', async () => {
    mockQueued = { push_tokens: [{ error: ERR }] }
    await pushModule('pushNotifications.web.ts').registerPushToken()
    expect(noTimes(mockCalls)).toEqual([UPSERT])
    expect(pushSteps()).toEqual([])
  })

  it('turning off unsubscribes then deletes; signing out only deletes; neither fails on a refusal', async () => {
    const DELETE = ['push_tokens.delete()', 'push_tokens.eq("token", "https://push/1")']
    const push = pushModule('pushNotifications.web.ts')
    mockQueued = { push_tokens: [{ error: ERR }, { error: ERR }] }
    await push.disableWebPush()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    expect(mockCalls).toEqual(DELETE)
    await push.forgetWebPushToken()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    expect(mockCalls).toEqual([...DELETE, ...DELETE])
  })
})
