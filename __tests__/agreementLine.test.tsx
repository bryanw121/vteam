/** The sign-in / sign-up agreement line (Dec 12 2026): agree to the Terms, acknowledge the Privacy Policy, both links open. */
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { AgreementLine } from '../components/legal/AgreementLine'

const flat = (node: unknown): string =>
  typeof node === 'string' ? node : Array.isArray(node) ? node.map(flat).join('') : node && typeof node === 'object' && 'props' in node ? flat((node as { props: { children?: unknown } }).props.children) : ''

describe('AgreementLine', () => {
  it('agrees to the Terms and acknowledges the Privacy Policy', () => {
    render(<AgreementLine action="continuing" onOpenTerms={() => {}} onOpenPrivacy={() => {}} />)
    const text = flat(screen.getByTestId('agreement-line').props.children).replace(/\s+/g, ' ')
    expect(text).toBe("By continuing, you agree to VTeam's Terms and acknowledge its Privacy Policy.")
  })

  it('each link opens its page', () => {
    const terms = jest.fn()
    const privacy = jest.fn()
    render(<AgreementLine action="continuing" onOpenTerms={terms} onOpenPrivacy={privacy} />)
    fireEvent.press(screen.getByTestId('agreement-terms'))
    fireEvent.press(screen.getByTestId('agreement-privacy'))
    expect(terms).toHaveBeenCalledTimes(1)
    expect(privacy).toHaveBeenCalledTimes(1)
  })
})
