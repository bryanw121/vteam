/**
 * Every shared button is announced as a button (UAT, Dec 5 2026): `Button` drew a
 * TouchableOpacity with no accessibilityRole, so on the web "Join game" was a plain div
 * with tabindex (screen readers read the text but not that it is a button) and VoiceOver
 * gave it no button trait. 215 call sites used it. axe has no rule for a focusable div
 * without a role, so nothing caught it.
 *
 * Guards: Button renders with the button role (and its busy/disabled state), and every
 * shared primitive in components/ui and components/Button.tsx that renders a
 * TouchableOpacity or Pressable sets an accessibilityRole (or role).
 */
import fs from 'fs'
import path from 'path'
import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { Button } from '../components/Button'

describe('Button role', () => {
  it('is exposed as a button with its label', () => {
    render(<Button label="Join game" onPress={() => {}} />)
    expect(screen.getByRole('button', { name: 'Join game' })).toBeTruthy()
  })

  it('keeps the button role while loading, marked busy and disabled', () => {
    render(<Button label="Join game" onPress={() => {}} loading testID="b" />)
    const el = screen.getByTestId('b')
    expect(el.props.accessibilityRole).toBe('button')
    expect(el.props.accessibilityState).toEqual({ disabled: true, busy: true })
  })
})

describe('shared pressables declare a role', () => {
  const ROOT = path.join(__dirname, '..')
  const files = [
    'components/Button.tsx',
    ...fs.readdirSync(path.join(ROOT, 'components/ui'))
      .filter(f => /\.tsx$/.test(f))
      .map(f => `components/ui/${f}`),
  ]

  it.each(files)('%s', file => {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8')
    const pressables = src.match(/<(TouchableOpacity|Pressable|TouchableHighlight|TouchableWithoutFeedback)\b(?:=>|[^>])*>/g) ?? []
    // A tag with neither a role nor accessible={false} is read without saying it is a control.
    const missing = pressables.filter(tag => !/accessibilityRole=|\brole=|accessible=\{false\}|\{\.\.\./.test(tag))
    expect(missing.map(t => t.split('\n')[0])).toEqual([])
  })
})
