import { act, renderHook } from '@testing-library/react-native'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }) }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('../hooks/useNotifications', () => ({
  useNotifications: () => ({
    notifications: [],
    unreadCount: 2,
    refetch: jest.fn(),
    markRead: jest.fn(),
    markAllRead: jest.fn(),
    loading: false,
  }),
}))

import { useEventsNotifications } from '../hooks/useEventsNotifications'
import { routes } from '../utils/routes'

// Dec 13 2026: on phones the Events bell opened a panel over the feed; Bryan wanted the full
// inbox, which has room to read. Phones go straight to the inbox; wider screens keep the panel.
describe('Events bell', () => {
  beforeEach(() => mockPush.mockClear())

  it('opens the full inbox on phones, with no panel', () => {
    const { result } = renderHook(() => useEventsNotifications({ opensInbox: true }))
    expect(result.current.popup).toBeNull()
    act(() => result.current.button.props.onPress())
    expect(mockPush).toHaveBeenCalledWith(routes.notifications())
  })

  it('opens the panel on wider screens', () => {
    const { result } = renderHook(() => useEventsNotifications())
    act(() => result.current.button.props.onPress())
    expect(mockPush).not.toHaveBeenCalled()
    expect(result.current.popup?.props.visible).toBe(true)
  })
})
