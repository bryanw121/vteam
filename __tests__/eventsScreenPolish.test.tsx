import React from 'react'
import { StyleSheet } from 'react-native'
import { render } from '@testing-library/react-native'
import { UpcomingDaysStrip } from '../components/events/CalendarPagers'
import { MyEventsRail } from '../components/MyEventsRail'
import { TAB_BAR_FADE_STOPS } from '../components/nav/TabBar'
import { MY_EVENT_STATUS_COPY } from '../constants/copy'
import { EventWithDetails, MyEventStatus, MyUpcomingEvent } from '../types'

// Dec 11 2026, Bryan's Events screenshot: each check here would have failed before its fix.

jest.mock('../hooks/useToday', () => ({ useToday: () => '2026-12-11' }))

const TODAY = '2026-12-11'

describe('day strip vs the "Any day" pill', () => {
  function strip(selectedDate: string) {
    return render(
      <UpcomingDaysStrip today={TODAY} lastDay="2027-01-11" selectedDate={selectedDate} markedDates={{}} onSelectDate={() => {}} />,
    )
  }

  it('does not show today as picked when no day is picked (the pill reads "Any day")', () => {
    const day = strip(TODAY).getByTestId(`strip-day-${TODAY}`)
    expect(day.props.accessibilityState.selected).toBe(false)
  })

  it('shows a picked day as picked', () => {
    const day = strip('2026-12-13').getByTestId('strip-day-2026-12-13')
    expect(day.props.accessibilityState.selected).toBe(true)
  })
})

describe('tab bar fade', () => {
  it('is fully opaque from the pill\'s lower half down, so no feed text shows under the bar', () => {
    expect(TAB_BAR_FADE_STOPS[TAB_BAR_FADE_STOPS.length - 1]).toBeLessThanOrEqual(0.6)
  })
})

function item(id: string, status: MyEventStatus): MyUpcomingEvent {
  return {
    event: {
      id, created_by: 'x', title: `Event ${id}`, location: 'Roots', event_date: '2026-12-12T19:00:00',
      duration_minutes: 120, max_attendees: 12, price: 0, profiles: {} as any,
    } as EventWithDetails,
    status, waitlistPosition: null, inProgress: false,
  }
}

describe('"You\'re signed up" rail', () => {
  it('pads its cards inside the scroll, so they scroll to the screen edge instead of being cut flat', () => {
    const view = render(<MyEventsRail items={[item('a', 'hosting'), item('b', 'attending')]} onPressEvent={() => {}} inset={24} />)
    const scroll = view.UNSAFE_getByProps({ horizontal: true })
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingHorizontal).toBe(24)
  })

  it('says what a request is waiting on, never a bare "Pending"', () => {
    const view = render(<MyEventsRail items={[item('a', 'requested')]} onPressEvent={() => {}} />)
    expect(view.getByText(MY_EVENT_STATUS_COPY.requested)).toBeTruthy()
    expect(view.queryByText('Pending')).toBeNull()
  })
})
