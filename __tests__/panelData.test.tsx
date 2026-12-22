import React from 'react'
import { AppState } from 'react-native'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native'
import { __resetQueryCache } from '../lib/query'
import { toast } from '../lib/toast'
import AdminMetricsScreen from '../app/(app)/(tabs)/settings/metrics/index'
import NotificationSettingsScreen from '../app/(app)/(tabs)/settings/notifications'
import { DetailsTab } from '../components/event/DetailsTab'
import { InviteModal } from '../components/tournament/InviteModal'
import { searchProfiles } from '../hooks/tournament/api'
import type { AdminReport, MetricsTab } from '../types'

/**
 * Characterization tests for the panels and cards that read their own data (refactor 11/12,
 * ideas/refactor-plan.md): the seven Admin metrics tabs, New game alerts, the forecast on a game
 * and the tournament's Invite players. What each one asks the server, when, what it does with a
 * failure and what its controls send, pinned through the screens before the reads move up out of
 * the components. The move must keep every assertion unchanged.
 */

const mockPush = jest.fn()
const mockSetParams = jest.fn()
let mockParams: Record<string, string> = {}
jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  usePathname: () => '/settings/metrics',
  useRootNavigationState: () => ({ key: 'root' }),
  useRouter: () => ({ push: mockPush, setParams: mockSetParams }),
  useLocalSearchParams: () => mockParams,
  useGlobalSearchParams: () => mockParams,
}))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/sentry', () => ({ Sentry: { addBreadcrumb: jest.fn(), captureException: jest.fn() } }))
jest.mock('../lib/toast', () => ({ toast: { show: jest.fn(), error: jest.fn() } }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'me', isGuest: false, loading: false }) }))
jest.mock('../contexts/tabs', () => ({ useTabsShell: () => ({ tabBarHeight: 0 }) }))
jest.mock('../utils/pushAskPlatform', () => ({ enablePush: jest.fn(), getPushState: async () => 'on' }))
jest.mock('../hooks/useMyProfile', () => ({
  useMyProfile: () => ({ profile: { id: 'me', notification_prefs: {} }, isLoading: false, error: null, refetch: jest.fn(), updateProfile: jest.fn() }),
}))
// The game page's other cards have tests of their own; here only the forecast is drawn.
jest.mock('../components/event/EventSummary', () => ({ EventFactChips: () => null, EventHostNote: () => null, EventWhenWhere: () => null, EventWhoIsIn: () => null }))
jest.mock('../components/event/BringListCard', () => ({ BringListCard: () => null }))
jest.mock('../hooks/event/useEventBringList', () => ({ useEventBringList: () => ({ items: [], pending: null }) }))
jest.mock('../hooks/useFriends', () => ({ useFriends: () => ({ data: { friends: [] } }) }))
const mockSearchMembers = jest.fn()
jest.mock('../lib/memberSearch', () => ({ searchMembers: (...a: unknown[]) => mockSearchMembers(...a) }))

let mockCalls: string[] = []
let mockAnswers: Record<string, { data?: unknown; error?: { message: string } | null }> = {}
function mockChain(table: string): unknown {
  const at = mockCalls.push(table) - 1
  const proxy: unknown = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') return (ok: (v: unknown) => unknown) => Promise.resolve(mockAnswers[table] ?? { data: null, error: null }).then(ok)
      return (...args: unknown[]) => { mockCalls[at] += `.${prop}(${args.map(a => JSON.stringify(a)).join(', ')})`; return proxy }
    },
  })
  return proxy
}
jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => mockChain(table),
    rpc: (name: string, args?: unknown) => {
      mockCalls.push(`${name}(${args ? JSON.stringify(args) : ''})`)
      return Promise.resolve(mockAnswers[name] ?? { data: null, error: null })
    },
  },
}))

const NOW = new Date('2026-12-20T18:00:00Z')
const DOWN = { data: null, error: { message: 'down' } }
const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(0) })
const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms) })
/** What went out since the last look, without the admin check every tab starts with. */
const sent = () => { const c = mockCalls.filter(x => !x.startsWith('current_user_is_admin')); mockCalls = []; return c }

beforeEach(() => {
  jest.useFakeTimers({ now: NOW })
  __resetQueryCache()
  mockCalls = []
  mockParams = {}
  mockAnswers = { current_user_is_admin: { data: true, error: null } }
  jest.clearAllMocks()
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true, writable: true })
})
afterEach(() => { cleanup(); jest.useRealTimers() })

async function openTab(tab: MetricsTab, params: Record<string, string> = {}) {
  mockParams = { tab, ...params }
  render(<AdminMetricsScreen />)
  await settle()
  await settle()
}

const PERSON = { user_id: 'u1', id: 'u1', username: 'ana', first_name: 'Ana', last_name: 'Ruiz', avatar_url: null }
const EVENTS = { filters: [], outside: [], shares: [], scorekeeper: { started: 0, finished: 0 }, funnel: {} }
const TERMS = { searches: 12, min_devices: 3, terms: [{ term: 'sand', searches: 5, devices: 4, empty: 1 }], no_results: [] }

describe('Admin metrics: what each tab asks for', () => {
  const FROM_30 = '2026-11-21', FROM_7 = '2026-12-14', TO = '2026-12-20'
  const range = (from: string) => JSON.stringify({ p_from: from, p_to: TO })

  it.each<[MetricsTab, string[]]>([
    ['overview', [`admin_metrics_overview(${range(FROM_30)})`, `admin_metrics_events(${range(FROM_30)})`]],
    ['live', ['admin_online_now()', 'admin_traffic_series({"p_minutes":60})']],
    ['people', ['admin_users({"p_search":"","p_sort":"last_seen","p_limit":50,"p_offset":0})']],
    ['retention', ['admin_retention({"p_weeks":12})']],
    ['search', [`admin_search_terms(${range(FROM_30)})`, `admin_metrics_events(${range(FROM_30)})`]],
    ['refunds', [`admin_refund_metrics(${range(FROM_30)})`]],
    ['reports', ['admin_reports({"p_status":"open"})']],
  ])('%s sends only its own reads', async (tab, reads) => {
    await openTab(tab)
    expect(sent()).toEqual(reads)
  })

  it.each<[MetricsTab, string, string]>([
    ['overview', 'admin_metrics_overview', 'Could not load metrics.'],
    ['live', 'admin_online_now', 'Could not load who is online.'],
    ['people', 'admin_users', 'Could not load people.'],
    ['retention', 'admin_retention', 'Could not load retention.'],
    ['search', 'admin_search_terms', 'Could not load search and filters.'],
    ['refunds', 'admin_refund_metrics', 'Could not load refunds.'],
    ['reports', 'admin_reports', 'Could not load reports.'],
  ])('%s says so when its read fails, and Retry reads again', async (tab, rpc, words) => {
    mockAnswers[rpc] = DOWN
    await openTab(tab)
    await wait(10_000)
    expect(screen.getByText(words)).toBeTruthy()
    sent()
    fireEvent.press(screen.getByRole('button', { name: /retry|try again/i }))
    await settle()
    expect(sent().some(c => c.startsWith(rpc))).toBe(true)
  })

  it.each<[MetricsTab, string[]]>([
    ['overview', ['admin_metrics_overview', 'admin_metrics_events']],
    ['search', ['admin_search_terms', 'admin_metrics_events']],
    ['refunds', ['admin_refund_metrics']],
  ])('%s: 7 days reads that range and goes in the address', async (tab, rpcs) => {
    await openTab(tab)
    sent()
    fireEvent.press(screen.getByTestId('metrics-range-7'))
    await settle()
    expect(sent()).toEqual(rpcs.map(r => `${r}(${range(FROM_7)})`))
    expect(mockSetParams).toHaveBeenCalledWith({ range: '7' })
  })

  it('Live refreshes who is online every 15 s and the charts every minute, and stops when closed', async () => {
    mockAnswers.admin_online_now = { data: { at: NOW.toISOString(), online: 1, signed_in: 1, guests: 0, today_peak: null, by_platform: {}, by_screen: [], people: [{ ...PERSON, screen: '/', platform: 'web', app_version: null, started_at: NOW.toISOString() }], guest_screens: [], guest_platforms: [] }, error: null }
    await openTab('live', { span: '12h' })
    expect(sent()).toEqual(['admin_online_now()', 'admin_traffic_series({"p_minutes":720})'])
    await wait(60_000)
    const calls = sent()
    expect(calls.filter(c => c.startsWith('admin_online_now')).length).toBeGreaterThanOrEqual(3)
    expect(calls.filter(c => c.startsWith('admin_traffic_series')).length).toBeLessThanOrEqual(1)
    fireEvent.press(screen.getByTestId('metrics-live-person-u1'))
    expect(mockPush).toHaveBeenCalledTimes(1)
    fireEvent.press(screen.getByTestId('metrics-span-3h'))
    await settle()
    expect(sent()).toContain('admin_traffic_series({"p_minutes":180})')
    screen.unmount()
    await wait(120_000)
    expect(sent()).toEqual([])
  })

  it('People searches 300 ms after typing stops, sorts, and shows 50 more at a time', async () => {
    const row = { ...PERSON, last_seen: NOW.toISOString(), online: false, platform: 'web', app_version: null, old_build: false, sessions_30d: 3, created_at: NOW.toISOString() }
    mockAnswers.admin_users = { data: { total: 120, active_30d: 9, rows: Array.from({ length: 50 }, (_, i) => ({ ...row, id: `u${i}` })) }, error: null }
    await openTab('people')
    await wait(300)
    sent()
    fireEvent.press(screen.getByText('Show 50 more'))
    await settle()
    expect(sent()).toEqual(['admin_users({"p_search":"","p_sort":"last_seen","p_limit":100,"p_offset":0})'])
    fireEvent.press(screen.getByTestId('metrics-sort-newest'))
    await settle()
    expect(sent()).toEqual(['admin_users({"p_search":"","p_sort":"newest","p_limit":50,"p_offset":0})'])
    fireEvent.changeText(screen.getByTestId('metrics-people-search'), 'an')
    await wait(200)
    fireEvent.changeText(screen.getByTestId('metrics-people-search'), 'ana ')
    await wait(299)
    expect(sent()).toEqual([])
    await wait(1)
    expect(sent()).toEqual(['admin_users({"p_search":"ana","p_sort":"newest","p_limit":50,"p_offset":0})'])
    fireEvent.press(screen.getByTestId('metrics-person-u0'))
    expect(mockPush).toHaveBeenCalledTimes(1)
  })

  it('Search waits for both reads before drawing', async () => {
    mockAnswers.admin_search_terms = { data: TERMS, error: null }
    mockAnswers.admin_metrics_events = DOWN
    await openTab('search')
    expect(screen.queryByTestId('search-terms')).toBeNull()
    await wait(10_000)
    mockAnswers.admin_metrics_events = { data: EVENTS, error: null }
    sent()
    fireEvent.press(screen.getByRole('button', { name: /retry|try again/i }))
    await settle()
    expect(sent()).toHaveLength(2)
    expect(screen.getByTestId('search-terms')).toBeTruthy()
  })
})

describe('Admin metrics: Reports', () => {
  const REPORT = {
    id: 'r1', reason: 'spam', status: 'open', created_at: NOW.toISOString(), context_kind: 'dm', target_id: 'u9', target_name: 'Ben Cole', target_username: 'ben',
    reporter_username: 'ana', target_open_reports: 1, context_snapshot: null, details: null, resolution_note: null,
  } as unknown as AdminReport
  beforeEach(() => { mockAnswers.admin_reports = { data: [REPORT], error: null } })

  it.each([
    ['dismiss', 'Report dismissed'], ['warn', 'Warning sent'], ['suspend', 'Marked suspended'],
  ])('%s is sent, said, and the list read again', async (action, words) => {
    await openTab('reports')
    sent()
    fireEvent.press(screen.getByTestId(`report-${action}-r1`))
    await settle()
    expect(sent()).toEqual([`admin_resolve_report({"p_id":"r1","p_action":"${action}"})`, 'admin_reports({"p_status":"open"})'])
    expect(toast.show).toHaveBeenCalledWith({ message: words, variant: 'success' })
  })

  it('All reads every report, and a name opens the player', async () => {
    await openTab('reports')
    sent()
    fireEvent.press(screen.getByText('Ben Cole (@ben)'))
    expect(mockPush).toHaveBeenCalledTimes(1)
    fireEvent.press(screen.getByTestId('reports-filter-all'))
    await settle()
    expect(sent()).toEqual(['admin_reports({"p_status":"all"})'])
  })

  it('what a refused action says today', async () => {
    mockAnswers.admin_resolve_report = DOWN
    await openTab('reports')
    fireEvent.press(screen.getByTestId('report-warn-r1'))
    await settle()
    const first = [(toast.show as jest.Mock).mock.calls.length, (toast.error as jest.Mock).mock.calls.length]
    fireEvent.press(screen.getByTestId('report-warn-r1'))
    await settle()
    const second = [(toast.show as jest.Mock).mock.calls.length, (toast.error as jest.Mock).mock.calls.length]
    expect({ first, second }).toMatchInlineSnapshot(`
{
  "first": [
    1,
    0,
  ],
  "second": [
    1,
    1,
  ],
}
`)
  })
})

describe('New game alerts (Settings, Notifications)', () => {
  const saves = () => sent().filter(c => c.startsWith('user_settings') && /upsert|update|insert/.test(c))

  it('waits 600 ms after the last tap, then saves once', async () => {
    render(<NotificationSettingsScreen />)
    await settle()
    fireEvent.press(screen.getByTestId('game-alerts-change'))
    await settle()
    sent()
    fireEvent.press(screen.getByTestId('game-alerts-surfaces-sand'))
    await wait(500)
    fireEvent.press(screen.getByTestId('game-alerts-surfaces-grass'))
    await wait(599)
    expect(saves()).toEqual([])
    await wait(1)
    const out = saves()
    expect(out).toHaveLength(1)
    expect(out[0]).toContain('"surfaces":["sand","grass"]')
  })

  it('leaving the page inside the 600 ms still saves', async () => {
    render(<NotificationSettingsScreen />)
    await settle()
    fireEvent.press(screen.getByTestId('game-alerts-change'))
    await settle()
    fireEvent.press(screen.getByTestId('game-alerts-times-weekend'))
    sent()
    screen.unmount()
    await settle()
    expect(saves()).toHaveLength(1)
  })
})

describe('the forecast on a game', () => {
  const realFetch = global.fetch
  const fetched = jest.fn()
  beforeEach(() => {
    global.fetch = fetched as unknown as typeof fetch
    fetched.mockResolvedValue({
      status: 200, headers: { get: () => 'application/json' },
      json: async () => ({ updatedAt: NOW.toISOString(), hours: [0, 1, 2, 3, 4].map(h => ({ t: new Date(Date.parse('2026-12-21T20:00:00Z') + h * 3_600_000).toISOString(), tempF: 71, pop: 5, short: 'Sunny', icon: 'day/skc' })) }),
    })
  })
  afterEach(() => { global.fetch = realFetch })

  const game = (o: object) => ({
    id: 'e1', title: 'Sand 4s', event_date: '2026-12-21T21:00:00Z', duration_minutes: 120, surface: 'sand', latitude: 30.267, longitude: -97.743,
    cancelled_at: null, created_by: 'host', price: null, venmo_handle: null, event_attendees: [], profiles: null, ...o,
  })
  const open = async (o: object = {}) => {
    const props = {
      event: game(o), data: { refreshing: false, refresh: jest.fn(), cohosts: [], userId: 'me', roster: { attendingRows: [] } },
      eventStatus: { isAttending: false, count: 0 }, isOwner: false, docScrollActive: false, descFooterHeight: 0, bottomInset: 0, payments: null,
    } as unknown as React.ComponentProps<typeof DetailsTab>
    render(<DetailsTab {...props} />)
    await settle()
    await settle()
  }

  it('a sand game tomorrow reads its court once and draws the hours', async () => {
    await open()
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(String(fetched.mock.calls[0][0])).toContain('/api/forecast?lat=30.27&lng=-97.74')
    expect(screen.getByTestId('forecast-headline')).toBeTruthy()
    expect(screen.getAllByTestId('forecast-cell-game').length).toBeGreaterThan(0)
  })

  it.each([
    ['indoor', { surface: 'indoor' }, false],
    ['without a place on the map', { latitude: null, longitude: null }, false],
    ['cancelled', { cancelled_at: NOW.toISOString() }, false],
    ['two weeks out (it says when)', { event_date: '2027-01-03T21:00:00Z' }, true],
  ])('a game that is %s reads nothing', async (_name, o, row) => {
    await open(o)
    expect(fetched).not.toHaveBeenCalled()
    expect(!!screen.queryByTestId('forecast-row')).toBe(row)
  })

  it('no answer draws nothing', async () => {
    fetched.mockRejectedValue(new Error('down'))
    await open()
    expect(screen.queryByTestId('forecast-row')).toBeNull()
  })
})

describe('Invite players (tournament)', () => {
  // `onSearch` is what the screen hands over after the move; before it the modal calls the same function itself.
  const Modal = InviteModal as React.ComponentType<Record<string, unknown>>
  const onInvite = jest.fn()
  const open = () => render(<Modal visible onClose={jest.fn()} viewerId="me" teams={[{ members: [{ user_id: 'u2' }] }]} invitingId={null} onInvite={onInvite} onSearch={searchProfiles} />)
  const type = (q: string) => fireEvent.changeText(screen.getByLabelText('Search players'), q)

  it('searches 600 ms after typing stops, leaves you out, and flags players already on a team', async () => {
    mockSearchMembers.mockResolvedValue([{ ...PERSON, email: 'never kept' }, { ...PERSON, id: 'u2', username: 'ben', first_name: 'Ben' }])
    open()
    type('a')
    await wait(400)
    type('an')
    await wait(599)
    expect(mockSearchMembers).not.toHaveBeenCalled()
    await wait(1)
    expect(mockSearchMembers.mock.calls).toEqual([['an', { limit: 20, exclude: ['me'] }]])
    expect(screen.getAllByText('Invite')).toHaveLength(1)
    expect(screen.getByText('Already registered')).toBeTruthy()
    fireEvent.press(screen.getByText('Invite'))
    expect(onInvite).toHaveBeenCalledWith('u1')
  })

  it('shows what went wrong', async () => {
    mockSearchMembers.mockRejectedValue(new Error('Slow down'))
    open()
    type('ana')
    await wait(600)
    expect(screen.getByText('Slow down')).toBeTruthy()
  })
})
