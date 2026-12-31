/**
 * The room each screen leaves for the on-screen keyboard, on both phones (Dec 21 2026 audit), with
 * the app's own components. Phone 390x844. iPhone: insets 59/34, the keyboard is 336 tall, home bar
 * included. Android with three buttons: bottom inset 48, and the system reports the keyboard as 300
 * tall with its top edge at 496, so it covers 348.
 */
import React from 'react'
import { readFileSync } from 'fs'
import { join } from 'path'
import { Dimensions, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native'
import { act, render, renderHook, screen } from '@testing-library/react-native'
import { KeyboardSpace } from '../../components/ui/KeyboardSpace'
import { ConfirmDialog } from '../../components/ui'
import { DiscussionTab } from '../../components/tournament/DiscussionTab'
import { ChatComposer } from '../../components/chat/ChatComposer'
import { ChatMessageList } from '../../components/ChatMessageList'
import { formScrollFor, useFormInView } from '../../hooks/useKeyboardSpace'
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

it('iPhone: a form on a card screen is lifted by the whole keyboard, though it measures as ending higher', async () => {
  // Dec 27 2026: New game's card starts 62 pt down, measureInWindow doesn't know, and Publish sat under the suggestions bar.
  phone('ios')
  viewBottom = WINDOW - 62
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: WINDOW, scale: 3, fontScale: 1 })
  render(<KeyboardSpace footer><Text>Publish</Text></KeyboardSpace>)
  await showKeyboard()
  expect(bottomOf('keyboard-space')).toBe(336)
})

it.each(['ios', 'android'] as const)('%s: a form whose button stays at the bottom is lifted whole', async os => {
  phone(os)
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: WINDOW, scale: 3, fontScale: 1 })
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

/**
 * Dec 31 2026, a Samsung: with the username box tapped, the password box and Sign in were under the
 * keyboard. The app only lifted the box being typed in.
 */
describe('a sign-in form shows its boxes and its button together above the keyboard', () => {
  const above = 80
  // A 384x832 phone, the keyboard's top at 490. Sign in's form at rest.
  const signIn = { top: 0, bottom: 490, offset: 0, above }
  const username = 440, password = 540, button = 660

  it.each([['username', username], ['password', password]])('typing the %s: both boxes and Sign in are in view', (_name, field) => {
    const y = formScrollFor({ ...signIn, field, button })!
    expect(button - y).toBeLessThanOrEqual(490)
    expect(username - y).toBeGreaterThanOrEqual(above)
  })

  it('a form taller than the room keeps the field being typed in, with its label', () => {
    const y = formScrollFor({ ...signIn, field: 440, button: 1200 })!
    expect(440 - y).toBe(above)
  })

  it('stays put when everything already shows, and never scrolls back up', () => {
    expect(formScrollFor({ ...signIn, bottom: 832, field: username, button })).toBeNull()
    expect(formScrollFor({ ...signIn, field: 60, button })).toBeNull()
  })

  it.each(['android', 'ios'] as const)('%s: the sign-in frame scrolls itself when the keyboard comes up', async os => {
    phone(os)
    const at: Record<string, [number, number]> = { form: [100, 700], button: [604, 56], field: [440, 50], scroller: [0, os === 'ios' ? 832 : 490] }
    const measured = (key: string) => ({ measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => cb(0, at[key][0], 384, at[key][1]) })
    const scrollTo = jest.fn()
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true)
    jest.spyOn(Keyboard, 'metrics').mockReturnValue({ screenX: 0, width: 384, screenY: 490, height: 342 })
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(measured('field') as never)
    const { result } = renderHook(() => useFormInView(above))
    result.current.scrollProps.ref.current = { ...measured('scroller'), scrollTo } as never
    result.current.formRef.current = measured('form') as never
    result.current.buttonRef.current = measured('button') as never
    act(() => result.current.onFormLayout({ nativeEvent: { layout: { x: 0, y: 100, width: 384, height: 700 } } } as never))
    if (os === 'ios') await send('keyboardDidShow', KEYBOARD.ios)
    else act(() => result.current.scrollProps.onLayout())
    expect(scrollTo).toHaveBeenCalledWith({ y: 194, animated: true })
  })

  it('every sign-in form goes through it: AuthScreen scrolls, and its button is AuthCta', () => {
    const read = (f: string) => readFileSync(join(__dirname, '../..', f), 'utf8')
    expect(read('components/auth/AuthScreen.tsx')).toMatch(/useFormInView\([\s\S]*AuthButtonRef\.Provider value=\{buttonRef[\s\S]*\{\.\.\.scrollProps\}/)
    expect(read('components/auth/AuthBits.tsx')).toMatch(/useContext\(AuthButtonRef\)[\s\S]*ref=\{buttonRef\}/)
    for (const f of ['login', 'register', 'reset-password']) {
      const forms = read(`app/(auth)/${f}.tsx`).split(/<AuthScreen\b/).slice(1).filter(form => /<Input\b/.test(form))
      expect([f, forms.length > 0 && forms.every(form => /<AuthCta\b/.test(form))]).toEqual([f, true])
    }
  })
})
