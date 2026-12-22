/** A guest joining a paid game keeps seeing what it costs (Dec 21 2026): after "Join · $12", sign-up and "Grab your spot?" said only the time and spots. */
import React from 'react'
import { readFileSync } from 'fs'
import { join } from 'path'
import { render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { JoinContextCard } from '../components/auth/JoinContextCard'
import { JoinIntentSheet } from '../components/event/JoinIntentSheet'
import { clearPendingAction, setPendingAction } from '../utils/pendingAction'

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
const saved = (price?: number | null) => setPendingAction({ kind: 'join', eventId: 'e', title: 'Grass Triples', startsAt: '2026-12-23T00:00:00Z', at: Date.now(), spotsLeft: 3, price })
afterEach(clearPendingAction)

it.each([[12, 'Tue, Dec 22 · 6:00 PM · $12 · 3 spots left'], [5.5, 'Tue, Dec 22 · 6:00 PM · $5.50 · 3 spots left'], [null, 'Tue, Dec 22 · 6:00 PM · 3 spots left'], [undefined, 'Tue, Dec 22 · 6:00 PM · 3 spots left']])('sign-up: a price of %s reads "%s"', (price, text) => {
  saved(price)
  render(<JoinContextCard />)
  expect(screen.getByTestId('join-context-details').props.children).toBe(text)
})

const sheet = (price: number | null, offer: 'join' | 'waitlist' | 'request' = 'join', layout: 'sheet' | 'dialog' = 'sheet') => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <JoinIntentSheet stage="offer" layout={layout} offer={offer} firstName="Ana" title="Grass Triples" when="Tue 6:00 PM" spotsLeft={3} price={price} joining={false} onJoin={() => {}} onNotNow={() => {}} onSetup={() => {}} onLater={() => {}} />
  </SafeAreaProvider>)

it.each(['sheet', 'dialog'] as const)('"Grab your spot?" (%s) shows it, on the button too', layout => {
  sheet(12, 'join', layout)
  expect(screen.getByTestId('join-intent-price').props.children).toBe('$12')
  expect(screen.getByText('Join · $12')).toBeTruthy()
})

it('a waitlist or request says the price beside its own button, and a free game says nothing', () => {
  const view = sheet(12, 'waitlist')
  expect(screen.getByText('Join the waitlist')).toBeTruthy()
  expect(screen.getByTestId('join-intent-price')).toBeTruthy()
  view.unmount()
  sheet(null)
  expect(screen.getByText('Join the game')).toBeTruthy()
  expect(screen.queryByTestId('join-intent-price')).toBeNull()
})

it('guard: the saved join carries the game’s price', () => {
  expect(readFileSync(join(__dirname, '../hooks/event/useEventAttendance.ts'), 'utf8')).toMatch(/setPendingAction\(\{[^}]*price: event\.price/)
})
