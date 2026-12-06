/** "Don't miss a game" (components/PushAskSheet): the first-open notifications ask. */
import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react-native'

let mockState = 'ask'
const mockEnable = jest.fn()
let mockSeen = new Set<string>()
const mockMarkDevice = jest.fn()
const mockMarkAccount = jest.fn()
const mockToast = jest.fn()

jest.mock('../utils/pushNotifications', () => ({
  getPushState: () => Promise.resolve(mockState),
  enablePush: () => mockEnable(),
}))
jest.mock('../utils/seenBanners', () => ({
  loadSeenBanners: () => Promise.resolve(mockSeen),
  markBannerSeenOnDevice: (id: string) => mockMarkDevice(id),
}))
jest.mock('../hooks/useUserSettings', () => ({
  useUserSettings: () => ({ settings: { seen_banners: [] }, isLoading: false }),
  markBannerSeenOnAccount: (u: string, id: string) => mockMarkAccount(u, id),
}))
jest.mock('../contexts/session', () => ({ useSession: () => ({ userId: 'u1', isGuest: false, loading: false }) }))
jest.mock('../contexts/tour', () => ({ useTour: () => ({ active: false, start: jest.fn(), stop: jest.fn() }) }))
jest.mock('expo-router', () => ({ usePathname: () => '/' }))
jest.mock('../lib/analytics', () => ({ track: jest.fn() }))
jest.mock('../lib/toast', () => ({ toast: { show: (o: unknown) => mockToast(o) } }))
jest.mock('../components/ui/BottomSheet', () => ({
  BottomSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <>{children}</> : null),
}))

import { PushAskSheet } from '../components/PushAskSheet'
import { PUSH_ASK_ID } from '../utils/pushAsk'

beforeEach(() => {
  jest.useFakeTimers()
  mockState = 'ask'; mockSeen = new Set(); mockEnable.mockReset(); mockMarkDevice.mockReset(); mockMarkAccount.mockReset(); mockToast.mockReset()
})
afterEach(() => jest.useRealTimers())

const settle = () => act(async () => { jest.advanceTimersByTime(2500); await Promise.resolve(); await Promise.resolve() })

it('asks on first open and turns push on from the tap', async () => {
  mockEnable.mockResolvedValue('on')
  render(<PushAskSheet />)
  await settle()
  expect(screen.getByTestId('push-ask-sheet')).toBeTruthy()
  expect(mockEnable).not.toHaveBeenCalled()
  await act(async () => { fireEvent.press(screen.getByTestId('push-ask-action')) })
  expect(mockEnable).toHaveBeenCalledTimes(1)
  expect(screen.queryByTestId('push-ask-sheet')).toBeNull()
  expect(mockMarkAccount).toHaveBeenCalledWith('u1', PUSH_ASK_ID)
  expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' }))
})

it('Not now records it, so it never comes back', async () => {
  render(<PushAskSheet />)
  await settle()
  fireEvent.press(screen.getByTestId('push-ask-not-now'))
  expect(screen.queryByTestId('push-ask-sheet')).toBeNull()
  expect(mockMarkDevice).toHaveBeenCalledWith(PUSH_ASK_ID)
})

it('stays away once seen, or when push is already on', async () => {
  mockSeen = new Set([PUSH_ASK_ID])
  const a = render(<PushAskSheet />)
  await settle()
  expect(screen.queryByTestId('push-ask-sheet')).toBeNull()
  a.unmount()
  mockSeen = new Set(); mockState = 'on'
  render(<PushAskSheet />)
  await settle()
  expect(screen.queryByTestId('push-ask-sheet')).toBeNull()
})
