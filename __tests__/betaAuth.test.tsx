/**
 * The beta site has no Google sign-in (CLAUDE.md, "The beta site"), so it must not offer it
 * (UAT Dec 5 2026, #542: a friend tapping "Continue with Google" on beta got an error).
 */
import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { GoogleButton, OrWithEmail } from '../components/auth/AuthBits'

const stage = process.env.EXPO_PUBLIC_SITE_STAGE
afterEach(() => { process.env.EXPO_PUBLIC_SITE_STAGE = stage })

describe('Google sign-in on the beta site', () => {
  it('is offered everywhere else', () => {
    delete process.env.EXPO_PUBLIC_SITE_STAGE
    render(<><GoogleButton loading={false} onPress={() => {}} /><OrWithEmail /></>)
    expect(screen.getByTestId('auth-google')).toBeTruthy()
    expect(screen.getByText('or with email')).toBeTruthy()
  })

  it('is not offered on beta, and neither is "or with email"', () => {
    process.env.EXPO_PUBLIC_SITE_STAGE = 'beta'
    render(<><GoogleButton loading={false} onPress={() => {}} /><OrWithEmail /></>)
    expect(screen.queryByTestId('auth-google')).toBeNull()
    expect(screen.queryByText('or with email')).toBeNull()
  })
})
