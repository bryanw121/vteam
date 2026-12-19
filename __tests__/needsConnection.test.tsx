import React from 'react'
import { readFileSync } from 'fs'
import { act, render } from '@testing-library/react-native'
import { __resetServerHealth, reportRequest } from '../lib/serverHealth'
import { RsvpButton } from '../components/eventCard/RsvpButton'

// #556: offline, every write control is disabled and says it needs a connection; nothing is queued
// (a queued Join could land in a full or paid game later).

beforeEach(() => __resetServerHealth())
afterEach(() => __resetServerHealth())

describe('offline write controls', () => {
  it('Join on a card is disabled while the device is offline, and back when it returns', () => {
    const onToggle = jest.fn()
    const view = render(<RsvpButton variant="row" isAttending={false} awaiting={null} loading={false} onToggle={onToggle} />)
    expect(view.queryByTestId('rsvp-needs-connection')).toBeNull()
    act(() => { reportRequest('network'); reportRequest('network') })
    const button = view.getByTestId('rsvp-needs-connection')
    expect(button.props.accessibilityState.disabled).toBe(true)
    act(() => { reportRequest('ok') })
    expect(view.queryByTestId('rsvp-needs-connection')).toBeNull()
  })

  it('a server outage is not "offline": the button stays (the request reports its own error)', () => {
    const view = render(<RsvpButton variant="row" isAttending={false} awaiting={null} loading={false} onToggle={() => {}} />)
    act(() => { reportRequest('timeout'); reportRequest('timeout') })
    expect(view.queryByTestId('rsvp-needs-connection')).toBeNull()
  })

  // Every control that sends something a player did asks the one hook, so they all disable alike.
  it.each([
    'components/eventCard/RsvpButton.tsx',
    'components/event/JoinFooter.tsx',
    'components/chat/ChatComposer.tsx',
    'components/event/CheersTab.tsx',
    'components/tournament/OverviewTab.tsx',
    'components/tournament/TeamsTab.tsx',
    'components/tournament/ScheduleTab.tsx',
  ])('%s disables itself offline through useNeedsConnection', file => {
    const src = readFileSync(file, 'utf8')
    expect(src).toMatch(/useNeedsConnection\(\)/)
  })
})
