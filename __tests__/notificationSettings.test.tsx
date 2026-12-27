import React from 'react'
import { Switch } from 'react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import { __resetQueryCache } from '../lib/query'
import NotificationSettingsScreen from '../app/(app)/(tabs)/settings/notifications'

jest.mock('expo-router', () => ({ useFocusEffect: () => {} }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }))
jest.mock('../lib/sentry', () => ({ Sentry: { captureException: jest.fn() } }))
jest.mock('../contexts/session', () => ({
  useSession: () => ({ session: null, userId: 'u1', isGuest: false, loading: false }),
}))

type Update = { patch: Record<string, unknown>; release: (r: { error: unknown }) => void }
let mockUpdates: Update[]
let mockUpserts: Record<string, unknown>[]
let mockLeads: number[] | null
let mockSettingsReads: string[]

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: (columns: string) => {
        const chain: Record<string, unknown> = {}
        chain.eq = () => chain
        chain.maybeSingle = () => {
          if (table !== 'user_settings') return Promise.resolve({ data: null, error: null })
          // One read of the row: useMyProfile takes the switches from useUserSettings' query (#224).
          mockSettingsReads.push(columns)
          return Promise.resolve({
            data: mockLeads === null && mockPrefs === null
              ? null
              : { user_id: 'u1', home_city_id: null, seen_banners: [], reminder_lead_minutes: 120, reminder_leads: mockLeads ?? [1440, 120], home_city: null, notification_prefs: mockPrefs },
            error: null,
          })
        }
        chain.single = () => Promise.resolve({
          data: {
            id: 'u1', username: 'bryan', first_name: null, last_name: null, avatar_url: null, position: [],
            skill_level: null, created_at: 'x', selected_border: null, selected_card_bg: null, bio: null,
          },
          error: null,
        })
        return chain
      },
      update: () => ({ eq: () => Promise.reject(new Error(`unexpected ${table} update`)) }),
      upsert: (patch: Record<string, unknown>) => {
        if (table !== 'user_settings') return Promise.reject(new Error(`unexpected ${table} upsert`))
        // Notification switches (useMyProfile) are held until the test releases them; lead time saves at once.
        if ('notification_prefs' in patch) return new Promise(release => { mockUpdates.push({ patch, release }) })
        mockUpserts.push(patch)
        return Promise.resolve({ error: null })
      },
    }),
  },
}))

/** The seven group switches. */
function groupSwitches(view: ReturnType<typeof render>) {
  return view.UNSAFE_getAllByType(Switch).filter(s => String(s.props.testID ?? '').startsWith('notification-group-'))
}

async function flush() {
  await act(async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve()
  })
}

let mockPrefs: unknown = null

beforeEach(() => {
  __resetQueryCache()
  mockUpdates = []
  mockUpserts = []
  mockLeads = [1440, 120]
  mockSettingsReads = []
  mockPrefs = null
})

describe('notification settings (Layout A)', () => {
  it('shows the push switch and seven groups, not a switch per type', async () => {
    const view = render(<NotificationSettingsScreen />)
    await flush()
    expect(view.getByText('Push on this phone')).toBeTruthy()
    expect(groupSwitches(view)).toHaveLength(7)
    // Group switches plus the push switch; the per-type lists wait for Fine-tune.
    expect(view.UNSAFE_getAllByType(Switch)).toHaveLength(8)
    expect(view.queryByText(/coming soon/i)).toBeNull()
  })

  it('Fine-tune each one opens the per-type lists', async () => {
    const view = render(<NotificationSettingsScreen />)
    await flush()
    act(() => { fireEvent.press(view.getByTestId('notification-fine-tune')) })
    expect(view.getByText('In your inbox')).toBeTruthy()
    expect(view.getAllByText('Mentions')).toHaveLength(2)
  })

  it('a group switch turns off every type in it, in the inbox and as a push', async () => {
    const view = render(<NotificationSettingsScreen />)
    await flush()
    act(() => { fireEvent(view.getByTestId('notification-group-hosting'), 'valueChange', false) })
    const prefs = mockUpdates[0].patch.notification_prefs as { in_app: Record<string, boolean>; push: Record<string, boolean> }
    expect(prefs.in_app).toEqual({ join_request: false, late_dropout: false, running_late: false, bring_item_uncovered: false, cohost_added: false })
    expect(prefs.push).toEqual(prefs.in_app)
  })

  it('the push switch saves push.all', async () => {
    const view = render(<NotificationSettingsScreen />)
    await flush()
    act(() => { fireEvent(view.getByTestId('push-all'), 'valueChange', false) })
    expect(mockUpdates[0].patch.notification_prefs).toEqual({ in_app: {}, push: { all: false } })
  })

  it('flipping two switches quickly saves both (latest prefs win) with no false error', async () => {
    const view = render(<NotificationSettingsScreen />)
    await flush()
    const switches = groupSwitches(view)

    act(() => { fireEvent(switches[5], 'valueChange', false) })
    act(() => { fireEvent(switches[6], 'valueChange', false) })
    expect(mockUpdates).toHaveLength(1)
    expect(view.queryByText('Could not save settings. Please try again.')).toBeNull()

    await act(async () => { mockUpdates[0].release({ error: null }) })
    await flush()
    expect(mockUpdates).toHaveLength(2)
    const latest = mockUpdates[1].patch.notification_prefs as { in_app: Record<string, boolean> }
    expect(latest.in_app).toEqual({ club_poll: false, poll_game: false, club_poll_closed: false, tournament_updated: false, badge_earned: false })

    await act(async () => { mockUpdates[1].release({ error: null }) })
    await flush()
    expect(view.queryByText('Could not save settings. Please try again.')).toBeNull()
  })

  it('still reports a real failure of the latest save', async () => {
    const view = render(<NotificationSettingsScreen />)
    await flush()
    act(() => { fireEvent(groupSwitches(view)[0], 'valueChange', false) })
    await act(async () => { mockUpdates[0].release({ error: { message: 'denied' } }) })
    await flush()
    expect(view.getByText('Could not save settings. Please try again.')).toBeTruthy()
  })

  it('reads user_settings once for the switches and the reminders (#224)', async () => {
    render(<NotificationSettingsScreen />)
    await flush()
    expect(mockSettingsReads).toHaveLength(1)
    expect(mockSettingsReads[0]).toContain('notification_prefs')
    expect(mockSettingsReads[0]).toContain('reminder_leads')
  })
})

describe('Reminders', () => {
  it('says the day before and 2 hours before by default, even without a settings row', async () => {
    mockLeads = null
    const view = render(<NotificationSettingsScreen />)
    await flush()
    expect(view.getByText('Reminders the day before and 2 hours before')).toBeTruthy()
  })

  it('Change saves the list to user_settings', async () => {
    const view = render(<NotificationSettingsScreen />)
    await flush()
    act(() => { fireEvent.press(view.getByTestId('reminders-change')) })
    expect(view.getByTestId('reminder-lead-1440').props.value).toBe(true)
    expect(view.getByTestId('reminder-lead-60').props.value).toBe(false)
    await act(async () => { fireEvent(view.getByTestId('reminder-lead-1440'), 'valueChange', false) })
    await flush()
    expect(mockUpserts).toHaveLength(1)
    expect(mockUpserts[0]).toMatchObject({ user_id: 'u1', reminder_leads: [120] })
    expect(view.getByText('Reminders 2 hours before')).toBeTruthy()
  })

  it('with My games off the reminders line is hidden', async () => {
    mockPrefs = { in_app: { event_reminder: false, event_material_change: false, event_cancelled: false, waitlist_promoted: false, event_announcement: false, request_approved: false, request_denied: false }, push: { event_reminder: false, event_material_change: false, event_cancelled: false, waitlist_promoted: false, event_announcement: false, request_approved: false, request_denied: false } }
    const view = render(<NotificationSettingsScreen />)
    await flush()
    expect(view.getByTestId('notification-group-my_games').props.value).toBe(false)
    expect(view.queryByTestId('reminders-change')).toBeNull()
  })

  it('new game alerts: taps in the sheet are saved together, as one game_alerts object', async () => {
    jest.useFakeTimers()
    try {
      const view = render(<NotificationSettingsScreen />)
      await flush()
      act(() => { fireEvent.press(view.getByTestId('game-alerts-change')) })
      expect(view.getByTestId('game-alerts-summary').props.children).toBe('New games from your clubs, at most 3 a day.')
      act(() => { fireEvent(view.getByTestId('game-alerts-hosts'), 'valueChange', true) })
      act(() => { fireEvent.press(view.getByTestId('game-alerts-surfaces-sand')) })
      expect(mockUpserts.filter(p => 'game_alerts' in p)).toHaveLength(0)
      await act(async () => { jest.advanceTimersByTime(700) })
      const saved = mockUpserts.filter(p => 'game_alerts' in p)
      expect(saved).toHaveLength(1)
      expect(saved[0].game_alerts).toEqual({ clubs: true, hosts: true, surfaces: ['sand'], levels: [], times: [] })
    } finally {
      jest.useRealTimers()
    }
  })
})
