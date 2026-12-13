/**
 * The sign-in buttons look like one set (Dec 12 2026: Apple's system button scaled its title with
 * its height, so "Continue with Apple" read far larger than "Continue with Google"). Same title
 * font and size, same height and shape; only Apple's colours differ.
 */
import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen, waitFor } from '@testing-library/react-native'

jest.mock('expo-apple-authentication', () => ({ isAvailableAsync: () => Promise.resolve(true) }))
jest.mock('@expo/vector-icons/Ionicons', () => () => null)
jest.mock('../lib/betaSite', () => ({ isBetaSite: () => false }), { virtual: true })

// eslint-disable-next-line import/first
import { AppleButton } from '../components/auth/AppleButton.ios'
// eslint-disable-next-line import/first
import { GoogleButton } from '../components/auth/AuthBits'

const flat = (s: unknown) => StyleSheet.flatten(s as never) as Record<string, unknown>

describe('Continue with Apple matches Continue with Google', () => {
  it('same title font and size, same height and shape', async () => {
    render(<><AppleButton loading={false} onPress={() => {}} /><GoogleButton loading={false} onPress={() => {}} /></>)
    await waitFor(() => screen.getByTestId('auth-apple'))
    const apple = flat(screen.getByTestId('auth-apple').props.style)
    const google = flat(screen.getByTestId('auth-google').props.style)
    expect(apple.minHeight).toBe(google.minHeight)
    expect(apple.borderRadius).toBe(google.borderRadius)
    const appleTitle = flat(screen.getByText('Continue with Apple').props.style)
    const googleTitle = flat(screen.getByText('Continue with Google').props.style)
    expect(appleTitle.fontSize).toBe(googleTitle.fontSize)
    expect(appleTitle.fontFamily).toBe(googleTitle.fontFamily)
  })

  it("is our own button, never Apple's self-sizing system one", () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../components/auth/AppleButton.ios.tsx'), 'utf8')
    expect(src).not.toMatch(/<AppleAuthentication\.AppleAuthenticationButton/)
  })
})
