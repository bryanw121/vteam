/** Android's Back (Dec 21 2026): on step 4 of the tournament wizard it left the wizard, and it dropped a half-filled game without asking. */
import React from 'react'
import { BackHandler, Text } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'

let mockFocused = true
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }))

import { ConfirmDialog } from '../../components/ui'
import { useLeaveForm } from '../../hooks/useLeaveForm'
import { hasUnsavedForm } from '../../lib/unsavedForm'

let handlers: (() => boolean)[] = []
const pressBack = () => { let handled = false; act(() => { handled = handlers.length > 0 && handlers[handlers.length - 1]() }); return handled }

function Form({ changed, leave, step }: { changed: boolean; leave: () => void; step?: () => boolean }) {
  const l = useLeaveForm({ changed, leave, step })
  return <><Text onPress={l.back}>Back</Text><ConfirmDialog visible={l.asking} title="Discard this game?" confirmLabel="Discard" cancelLabel="Keep editing" onConfirm={l.discard} onCancel={l.keep} testIDPrefix="t" /></>
}

beforeEach(() => {
  mockFocused = true
  handlers = []
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_: string, fn: () => boolean) => {
    handlers.push(fn)
    return { remove: () => { handlers = handlers.filter(h => h !== fn) } }
  }) as never)
})
afterEach(() => jest.restoreAllMocks())

it('an untouched form leaves at once', () => {
  const leave = jest.fn()
  render(<Form changed={false} leave={leave} />)
  expect(pressBack()).toBe(true)
  expect(leave).toHaveBeenCalledTimes(1)
  expect(hasUnsavedForm()).toBe(false)
})

it.each(['system', 'on-screen'])('a changed form asks first (%s Back); Keep editing stays, Discard leaves', how => {
  const leave = jest.fn()
  const { unmount } = render(<Form changed leave={leave} />)
  const back = () => (how === 'system' ? void pressBack() : void fireEvent.press(screen.getByText('Back')))
  expect(hasUnsavedForm()).toBe(true)
  back()
  expect(leave).not.toHaveBeenCalled()
  fireEvent.press(screen.getByTestId('t-cancel'))
  expect(leave).not.toHaveBeenCalled()
  back()
  fireEvent.press(screen.getByTestId('t-confirm'))
  expect(leave).toHaveBeenCalledTimes(1)
  unmount()
  expect(hasUnsavedForm()).toBe(false)
})

it('on a later step it goes one step back, without asking', () => {
  const leave = jest.fn(), step = jest.fn(() => true)
  render(<Form changed leave={leave} step={step} />)
  pressBack()
  expect(step).toHaveBeenCalledTimes(1)
  expect(leave).not.toHaveBeenCalled()
  expect(screen.queryByText('Discard this game?')).toBeNull()
})

it('leaves Back alone while another screen is in front', () => {
  mockFocused = false
  render(<Form changed leave={jest.fn()} />)
  expect(handlers).toHaveLength(0)
})
