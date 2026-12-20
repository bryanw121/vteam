import React from 'react'
import { render } from '@testing-library/react-native'
import { ExternalSessionCard } from '../components/ExternalSessionCard'
import { darkColors, lightColors } from '../constants/theme'
import type { ExternalSession } from '../types'

/**
 * Dec 20 2026: on outside game cards the distance and price were buried mid-line in muted text
 * ("Blastros · 90 mi · Indoor open play · $7"), hard to read on the dark card and hard to compare.
 * They are now chips of their own, and the venue line uses the stronger text colour. This keeps
 * them out of the venue line and keeps every colour involved readable (4.5:1) in both themes.
 */
const session: ExternalSession = {
  id: 'blastros-2026-12-20-14:00',
  source_id: 'blastros',
  title: 'THE Blastros HTX VBALL',
  venue: 'Blastros',
  city: 'Houston',
  surface: 'indoor',
  session_type: 'Open play',
  level: null,
  price: '$7',
  starts_at: '2026-12-20T20:00:00.000Z',
  ends_at: '2026-12-20T22:00:00.000Z',
  signup_url: null,
  signup_label: null,
  note: null,
  verified_at: null,
  region: 'houston',
}

function luminance(hex: string): number {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('outside card: distance and price stand out', () => {
  it('shows distance and price as their own chips, not inside the venue line', () => {
    const r = render(<ExternalSessionCard session={session} distance="90 mi" onOpen={() => {}} />)
    expect(r.getByTestId('external-session-distance')).toBeTruthy()
    expect(r.getByTestId('external-session-price')).toBeTruthy()
    expect(r.getByText('90 mi')).toBeTruthy()
    expect(r.getByText('$7')).toBeTruthy()
    expect(r.getByText('Blastros · Indoor open play')).toBeTruthy()
  })

  it('leaves the chips out when there is no distance or price', () => {
    const r = render(<ExternalSessionCard session={{ ...session, price: null }} onOpen={() => {}} />)
    expect(r.queryByTestId('external-session-distance')).toBeNull()
    expect(r.queryByTestId('external-session-price')).toBeNull()
  })

  it.each([['light', lightColors], ['dark', darkColors]] as const)('every colour on the card reads at 4.5:1 in %s', (_mode, c) => {
    expect(contrast(c.subtextStrong, c.card)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(c.text, c.primarySoft)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(c.success, c.toastSuccessBg)).toBeGreaterThanOrEqual(4.5)
  })
})
