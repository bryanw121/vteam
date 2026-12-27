import React from 'react'
import { Modal, Text } from 'react-native'
import { act, render } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { BottomSheet } from '../components/ui/BottomSheet'
import { ASK_AGAIN_MS, MAX_ASKS, SHOWN_WAIT_MS } from '../hooks/useSheetShown'

// Dec 26 2026 (#723): after publishing a game on iPhone the share sheet never came up. iOS refuses a
// Modal while another screen is closing, never says `onShow`, and React Native doesn't ask again.
const phone = global as unknown as { __SHEETS_REFUSED__?: boolean }
beforeEach(() => { jest.useFakeTimers(); phone.__SHEETS_REFUSED__ = true })
afterEach(() => { jest.useRealTimers(); delete phone.__SHEETS_REFUSED__ })

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
const sheet = (visible: boolean, onClosed?: () => void) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <BottomSheet visible={visible} onDismiss={() => {}} onClosed={onClosed} title="It's live"><Text>Send it</Text></BottomSheet>
  </SafeAreaProvider>
)
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms) })

it('a sheet iOS refused is asked for again, and stays once it is up', () => {
  const onClosed = jest.fn()
  const { UNSAFE_getByType } = render(sheet(true, onClosed))
  const modal = () => UNSAFE_getByType(Modal).props
  expect(modal().visible).toBe(true)
  wait(SHOWN_WAIT_MS)
  expect(modal().visible).toBe(false)
  // iOS reports the withdrawn ask as a close; the screen must not hear that.
  act(() => modal().onDismiss?.())
  expect(onClosed).not.toHaveBeenCalled()
  wait(ASK_AGAIN_MS)
  expect(modal().visible).toBe(true)
  act(() => modal().onShow())
  wait(SHOWN_WAIT_MS * 10)
  expect(modal().visible).toBe(true)
})

it('a sheet that came up at once is left alone', () => {
  const { UNSAFE_getByType } = render(sheet(true))
  act(() => UNSAFE_getByType(Modal).props.onShow())
  wait(SHOWN_WAIT_MS * 3)
  expect(UNSAFE_getByType(Modal).props.visible).toBe(true)
})

it('stops asking after a few tries, and a later open starts over', () => {
  const { UNSAFE_getByType, rerender } = render(sheet(true))
  for (let i = 0; i < MAX_ASKS * 2; i++) { wait(SHOWN_WAIT_MS); wait(ASK_AGAIN_MS) }
  expect(UNSAFE_getByType(Modal).props.visible).toBe(true)
  rerender(sheet(false))
  rerender(sheet(true))
  wait(SHOWN_WAIT_MS)
  expect(UNSAFE_getByType(Modal).props.visible).toBe(false)
})
