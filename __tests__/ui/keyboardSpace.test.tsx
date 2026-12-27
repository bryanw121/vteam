/**
 * The room each screen leaves for the on-screen keyboard, on both phones (Dec 21 2026 audit), with
 * the app's own components. Phone 390x844. iPhone: insets 59/34, the keyboard is 336 tall, home bar
 * included. Android with three buttons: bottom inset 48, and the system reports the keyboard as 300
 * tall with its top edge at 496, so it covers 348.
 */
import React from 'react'
import { Dimensions, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native'
import { act, render, renderHook, screen } from '@testing-library/react-native'
import { KeyboardSpace } from '../../components/ui/KeyboardSpace'
import { ConfirmDialog } from '../../components/ui'
import { DiscussionTab } from '../../components/tournament/DiscussionTab'
import { ChatComposer } from '../../components/chat/ChatComposer'
import { ChatMessageList } from '../../components/ChatMessageList'
import { useKeyboardInset } from '../../hooks/event/useKeyboardInset'

const WINDOW = 844
const INSETS = { ios: { top: 59, bottom: 34, left: 0, right: 0 }, android: { top: 24, bottom: 48, left: 0, right: 0 } }
const mockInsets = { current: INSETS.ios }
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => mockInsets.current }))
jest.mock('../../hooks/useLiftStatusBar', () => ({ useLiftStatusBar: () => () => {} }))
jest.mock('../../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => false }))
jest.mock('../../components/DiscussionComposer', () => ({ DiscussionComposer: () => null }))

type Listener = (e: unknown) => void
let listeners: Record<string, Listener[]>
/** The measured view's bottom edge: the window's, or the keyboard's top when Android resized the window. */
let viewBottom = WINDOW

function phone(os: 'ios' | 'android') {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os })
  mockInsets.current = INSETS[os]
}
const KEYBOARD = {
  ios: { duration: 0, easing: 'keyboard', endCoordinates: { screenX: 0, width: 390, screenY: 508, height: 336 } },
  android: { duration: 0, easing: 'keyboard', endCoordinates: { screenX: 0, width: 390, screenY: 496, height: 300 } },
}
const send = async (name: string, e: unknown) => { await act(async () => { for (const cb of [...(listeners[name] ?? [])]) cb(e) }) }
const showKeyboard = () => Platform.OS === 'ios' ? send('keyboardWillShow', KEYBOARD.ios) : send('keyboardDidShow', KEYBOARD.android)
const hideKeyboard = () => send(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', {})
const bottomOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.paddingBottom ?? 0

beforeEach(() => {
  listeners = {}
  viewBottom = WINDOW
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, cb: Listener) => {
    (listeners[name] ??= []).push(cb)
    return { remove: () => { listeners[name] = listeners[name].filter(l => l !== cb) } }
  }) as never)
  // The view starts 300 pt down the window (a header is above it) and reaches its bottom.
  jest.spyOn((View as unknown as { prototype: { measureInWindow: () => void } }).prototype, 'measureInWindow')
    .mockImplementation(((cb: (x: number, y: number, w: number, h: number) => void) => cb(0, 300, 390, viewBottom - 300)) as never)
})
afterEach(() => { jest.restoreAllMocks(); phone('ios') })

describe('KeyboardSpace', () => {
  it('Android: leaves exactly what the keyboard covers, the navigation buttons included, and gives it back', async () => {
    phone('android')
    render(<KeyboardSpace><Text>form</Text></KeyboardSpace>)
    expect(bottomOf('keyboard-space')).toBe(0)
    await showKeyboard()
    expect(bottomOf('keyboard-space')).toBe(348)
    await hideKeyboard()
    expect(bottomOf('keyboard-space')).toBe(0)
  })

  it('Android: adds nothing when the window did resize', async () => {
    phone('android')
    viewBottom = KEYBOARD.android.endCoordinates.screenY
    render(<KeyboardSpace><Text>form</Text></KeyboardSpace>)
    await showKeyboard()
    expect(bottomOf('keyboard-space')).toBe(0)
  })

  it('Android: measures again when the window resizes after the keyboard came up', async () => {
    phone('android')
    render(<KeyboardSpace><Text>form</Text></KeyboardSpace>)
    await showKeyboard()
    viewBottom = KEYBOARD.android.endCoordinates.screenY
    await act(async () => { screen.getByTestId('keyboard-space').props.onLayout() })
    expect(bottomOf('keyboard-space')).toBe(0)
  })

  it('iPhone: a form is left to its scroll view (automaticallyAdjustKeyboardInsets), never both', async () => {
    render(<KeyboardSpace><Text>form</Text></KeyboardSpace>)
    await showKeyboard()
    expect(screen.queryByTestId('keyboard-space')).toBeNull()
    expect(screen.getByText('form')).toBeTruthy()
  })
})

it("iPhone: the room follows the keyboard when it gets taller, and its way out isn't a new size", async () => {
  // Dec 27 2026: the suggestions bar came up with the first letters, over Publish.
  phone('ios')
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: WINDOW, scale: 3, fontScale: 1 })
  const frame = (screenY: number) => ({ duration: 0, easing: 'keyboard', endCoordinates: { screenX: 0, width: 390, screenY, height: WINDOW - screenY } })
  render(<KeyboardSpace footer><Text>Publish</Text></KeyboardSpace>)
  await showKeyboard()
  await send('keyboardWillChangeFrame', frame(463))
  expect(bottomOf('keyboard-space')).toBe(WINDOW - 463)
  await hideKeyboard()
  await send('keyboardWillChangeFrame', frame(WINDOW))
  expect(bottomOf('keyboard-space')).toBe(0)
})

it.each(['ios', 'android'] as const)('%s: a form whose button stays at the bottom is lifted whole', async os => {
  phone(os)
  render(<KeyboardSpace footer><Text>Publish</Text></KeyboardSpace>)
  await showKeyboard()
  expect(bottomOf('keyboard-space')).toBe(os === 'ios' ? 336 : 348)
  await hideKeyboard()
  expect(bottomOf('keyboard-space')).toBe(0)
})

describe.each(['ios', 'android'] as const)('%s', os => {
  const covered = os === 'ios' ? 336 : 348
  beforeEach(() => phone(os))

  it('tournament discussion: the box sits on the keyboard, without the bottom inset', async () => {
    const props = { comments: [], viewerId: 'u', mentionableUsers: [], onRetry() {}, onPost() {} }
    render(<DiscussionTab {...(props as unknown as React.ComponentProps<typeof DiscussionTab>)} />)
    expect(bottomOf('tournament-discussion-box')).toBe(INSETS[os].bottom + 8)
    await showKeyboard()
    expect(bottomOf('keyboard-space')).toBe(covered)
    expect(bottomOf('tournament-discussion-box')).toBe(8)
  })

  it('game discussion: the box is lifted by all the keyboard covers', async () => {
    jest.spyOn(require('react-native').Dimensions, 'get').mockReturnValue({ width: 390, height: WINDOW, scale: 1, fontScale: 1 })
    const { result } = renderHook(() => useKeyboardInset(true))
    await showKeyboard()
    expect(result.current).toBe(covered)
  })

  it('chat: no gap for the home bar between the message box and the keyboard', async () => {
    const composer = { suggestions: [], text: '', onChangeText() {}, onSelectionChange() {} }
    render(<ChatComposer {...({ composer, isClub: false, replyLabel: '', replyBody: '' } as unknown as React.ComponentProps<typeof ChatComposer>)} />)
    const resting = bottomOf('chat-composer')
    await showKeyboard()
    expect(resting - bottomOf('chat-composer')).toBe(INSETS[os].bottom)
    await hideKeyboard()
    expect(bottomOf('chat-composer')).toBe(resting)
  })
})

it('chat: dragging the messages closes the keyboard on phones, as on the web', () => {
  const onUserDrag = jest.fn()
  const props = { messages: [], myId: 'u', renderMessage: () => null, hasMore: false, onLoadMore() {}, refreshing: false, onRefresh() {}, onUserDrag }
  const { UNSAFE_getByType } = render(<ChatMessageList {...(props as unknown as React.ComponentProps<typeof ChatMessageList>)} />)
  UNSAFE_getByType(require('react-native').FlatList).props.onScrollBeginDrag?.()
  expect(onUserDrag).toHaveBeenCalledTimes(1)
})

it('a dialog moves above the keyboard, buttons and all', () => {
  const { UNSAFE_getByType } = render(<ConfirmDialog visible title="Add a +1" confirmLabel="Add" onConfirm={() => {}} onCancel={() => {}} />)
  expect(UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBe('padding')
})
