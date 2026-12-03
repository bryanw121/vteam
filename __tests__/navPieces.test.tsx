import React from 'react'
import { act, render, renderHook, screen } from '@testing-library/react-native'

const mockPush = jest.fn()
let mockSignedIn = false
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('../hooks/useRequireSignIn', () => ({ useRequireSignIn: () => () => mockSignedIn }))

import { useCreateMenu } from '../hooks/nav/useCreateMenu'
import { UnreadPip } from '../components/ui/UnreadPip'

describe('useCreateMenu (the Host sheet, #426 / #470)', () => {
  beforeEach(() => { jest.useFakeTimers(); mockPush.mockClear() })
  afterEach(() => jest.useRealTimers())

  it('opens and closes, and closes when an option is picked', () => {
    mockSignedIn = true
    const { result } = renderHook(() => useCreateMenu())
    expect(result.current.open).toBe(false)
    act(() => result.current.show())
    expect(result.current.open).toBe(true)
    act(() => result.current.hide())
    expect(result.current.open).toBe(false)
    act(() => result.current.show())
    act(() => result.current.choose({ label: 'Book a court', path: '/book', icon: 'calendar-clear-outline', requiresAuth: false } as never))
    expect(result.current.open).toBe(false)
  })

  it('a guest picking an option that needs an account goes to sign-in, not the screen', () => {
    mockSignedIn = false
    const { result } = renderHook(() => useCreateMenu())
    act(() => { result.current.choose({ label: 'Open Play', path: '/host', icon: 'people-outline', requiresAuth: true } as never); jest.runAllTimers() })
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('public options open for anyone, account options once signed in', () => {
    mockSignedIn = false
    const { result } = renderHook(() => useCreateMenu())
    act(() => { result.current.choose({ label: 'Book a court', path: '/book', icon: 'calendar-clear-outline', requiresAuth: false } as never); jest.runAllTimers() })
    expect(mockPush).toHaveBeenLastCalledWith('/book')
    mockSignedIn = true
    act(() => { result.current.choose({ label: 'Open Play', path: '/host', icon: 'people-outline', requiresAuth: true } as never); jest.runAllTimers() })
    expect(mockPush).toHaveBeenLastCalledWith('/host')
  })
})

describe('UnreadPip (#426)', () => {
  it('draws nothing at 0, the count, or 99+', () => {
    const { rerender } = render(<UnreadPip count={0} testID="pip" />)
    expect(screen.queryByTestId('pip')).toBeNull()
    rerender(<UnreadPip count={3} testID="pip" />)
    expect(screen.getByText('3')).toBeTruthy()
    rerender(<UnreadPip count={250} size="sm" testID="pip" />)
    expect(screen.getByText('99+')).toBeTruthy()
  })
})
