/** First place stands tallest (Dec 21 2026: second did), and a lone prize is shown at all. */
import React from 'react'
import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }))
import { OverviewTab } from '../components/tournament/OverviewTab'

const noop = () => {}
const prize = (n: number) => ({ id: `p${n}`, place_label: `Place ${n}`, amount: `$${100 / n}`, description: null })
const open = (n: number) => render(<OverviewTab {...({
  tournament: { id: 't', title: 'T', status: 'published', price: 0, start_date: '2027-01-09T15:00:00Z', format: 'bracket', min_roster_size: 6, max_roster_size: 9, skill_levels: [] },
  rules: null, prizes: Array.from({ length: n }, (_, i) => prize(i + 1)), teams: [], myTeam: null, invites: [], announcements: [], isCreator: false,
  registrationOpen: false, onRegister: noop, onSignUpSolo: noop, registeredTeams: 0, podium: null, teamName: () => 'x', myResult: null,
} as unknown as React.ComponentProps<typeof OverviewTab>)} />)
const height = (place: number) => StyleSheet.flatten(screen.getByTestId(`prize-step-${place}`).props.style).height as number

it('1st, 2nd, 3rd go down in height', () => {
  open(3)
  expect(height(1)).toBeGreaterThan(height(2))
  expect(height(2)).toBeGreaterThan(height(3))
})

it.each([1, 2])('%s prize(s): every one has its step', n => {
  open(n)
  for (let place = 1; place <= n; place++) expect(height(place)).toBeGreaterThan(0)
})
