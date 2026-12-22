/** "Match device": the phone turning dark at sunset waits for an unsaved form (Dec 21 2026). */
import { Appearance, AppState, Keyboard } from 'react-native'

const mockReload = jest.fn(() => Promise.resolve())
jest.mock('expo-updates', () => ({ reloadAsync: () => mockReload() }))
jest.mock('../lib/analytics', () => ({ track: jest.fn(), flush: jest.fn(() => Promise.resolve()) }))
jest.mock('../lib/appearanceStore', () => ({ readAppearancePref: () => 'system', readFollowReloadAt: () => null, writeAppearancePref: jest.fn(), writeFollowReloadAt: jest.fn() }))
jest.mock('../constants/theme', () => ({ ...jest.requireActual('../constants/theme'), colorScheme: 'light' }))

import { DevSettings } from 'react-native'
import { startAppearanceFollow } from '../lib/appearance'
import { setUnsavedForm } from '../lib/unsavedForm'

it('restarts in the new scheme only once nothing is unsaved', async () => {
  jest.useFakeTimers()
  let scheme: 'light' | 'dark' = 'light'
  let changed = () => {}
  jest.spyOn(Appearance, 'getColorScheme').mockImplementation(() => scheme)
  jest.spyOn(Appearance, 'addChangeListener').mockImplementation(((fn: () => void) => { changed = fn; return { remove: () => {} } }) as never)
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false)
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true })
  const restart = jest.spyOn(DevSettings, 'reload').mockImplementation(() => {})
  const settle = async () => { jest.advanceTimersByTime(1000); for (let i = 0; i < 5; i++) await Promise.resolve() }

  const stop = startAppearanceFollow()
  scheme = 'dark'
  setUnsavedForm('host', true)
  changed()
  await settle()
  expect(restart).not.toHaveBeenCalled()
  setUnsavedForm('host', false)
  changed()
  await settle()
  expect(restart).toHaveBeenCalledTimes(1)
  stop()
  jest.useRealTimers()
})
