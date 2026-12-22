/**
 * What a phone refused is said, with the way to its Settings (Dec 21 2026: "Push on this phone" showed
 * on while the phone blocked every notification, and no message opened Settings).
 */
import React from 'react'
import { AppState, Linking } from 'react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { PhonePushCard } from '../components/settings/PhonePushCard'
import { usePushState } from '../hooks/usePushState'
import { openPhoneSettings } from '../lib/phoneSettings'
import type { WebPushState } from '../types'

let mockState: WebPushState = 'on'
jest.mock('../utils/pushAskPlatform', () => ({ getPushState: () => Promise.resolve(mockState), enablePush: jest.fn() }))
jest.mock('../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => false }))

const onChange = jest.fn()
function Card() {
  const { state } = usePushState()
  return <PhonePushCard wanted phone={state} disabled={false} onChange={onChange} onOpenSettings={openPhoneSettings} />
}
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve() })

it.each([['on', true], ['ask', false], ['blocked', false], ['unsupported', true]] as const)('the phone says %s: the switch is %s', async (state, on) => {
  mockState = state
  const view = render(<Card />)
  await settle()
  expect(view.getByTestId('push-all').props.value).toBe(on)
  expect(!!view.queryByTestId('push-open-settings')).toBe(state === 'blocked')
})

it('blocked: opens Settings, and coming back with it allowed turns the switch on', async () => {
  mockState = 'blocked'
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue()
  let foreground: (s: string) => void = () => {}
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => { foreground = cb; return { remove() {} } }) as never)
  const view = render(<Card />)
  await settle()
  fireEvent.press(view.getByTestId('push-open-settings'))
  expect(open).toHaveBeenCalledTimes(1)
  mockState = 'on'
  await act(async () => { foreground('active') })
  await settle()
  expect(view.getByTestId('push-all').props.value).toBe(true)
})

it('the notifications page shows what the phone allows, not only what the account chose', () => {
  const src = readFileSync(resolve(__dirname, '../app/(app)/(tabs)/settings/notifications.tsx'), 'utf8')
  expect(src).toMatch(/<PhonePushCard[\s\S]*?phone=\{phonePush\.state\}/)
})

it('every message about a refused permission opens Settings', () => {
  const ROOT = resolve(__dirname, '..')
  const files = (dir: string): string[] => readdirSync(join(ROOT, dir)).flatMap(n => {
    const p = join(dir, n)
    return statSync(join(ROOT, p)).isDirectory() ? files(p) : /\.tsx?$/.test(n) && !/\.web\./.test(n) ? [p] : []
  })
  const missing = ['app', 'components', 'hooks', 'lib', 'utils'].flatMap(files).filter(f => {
    const src = readFileSync(join(ROOT, f), 'utf8')
    return /request\w*PermissionsAsync\(|=== 'blocked'\) toast/.test(src) && /toast\.show\(/.test(src) && !/phoneSettingsAction\(\)/.test(src)
  })
  expect(missing).toEqual([])
})
