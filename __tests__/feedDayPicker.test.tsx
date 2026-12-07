import React from 'react'
import { fireEvent, render } from '@testing-library/react-native'
import FeedDaySheet from '../components/events/FeedDaySheet'
import { FeedDayPill, dayPillLabel } from '../components/events/FeedDay'
import { FEED_DAY_COPY } from '../constants/copy'

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 20, bottom: 34, left: 0, right: 0 }),
}))

// The Events day picker (Dec 4 2026): a calendar of the feed window (a month), instead of
// time-of-day choices. Days past the window can't be picked, so the feed never jumps to a day
// it doesn't load.
const TODAY = '2026-12-04'
const marks = { '2026-12-12': { marked: true }, '2027-01-08': { marked: true } }

function sheet(selectedDate = TODAY, rangeEnd: string | null = null) {
  const onSelect = jest.fn()
  const onSelectRange = jest.fn()
  const view = render(
    <FeedDaySheet visible today={TODAY} selectedDate={selectedDate} rangeEnd={rangeEnd} markedDates={marks} onSelect={onSelect} onSelectRange={onSelectRange} onDismiss={() => {}} />,
  )
  return { view, onSelect, onSelectRange }
}

describe('FeedDaySheet', () => {
  it('picks one day: tap it, then Show', () => {
    const { view, onSelect } = sheet()
    fireEvent.press(view.getByTestId('day-sheet-2026-12-12'))
    expect(onSelect).not.toHaveBeenCalled()
    expect(view.getByTestId('day-sheet-hint').props.children).toBe(FEED_DAY_COPY.hintEnd('Sat, Dec 12'))
    expect(view.getByText(FEED_DAY_COPY.show(1))).toBeTruthy()
    fireEvent.press(view.getByTestId('day-sheet-show'))
    expect(onSelect).toHaveBeenCalledWith('2026-12-12')
  })

  it('picks a range like Google Flights: start, end, Show', () => {
    const { view, onSelect, onSelectRange } = sheet()
    fireEvent.press(view.getByTestId('day-sheet-2026-12-14'))
    fireEvent.press(view.getByTestId('day-sheet-2026-12-10'))
    expect(view.getByTestId('day-sheet-hint').props.children).toBe('Thu, Dec 10 – Mon, Dec 14')
    expect(view.getByText(FEED_DAY_COPY.show(1))).toBeTruthy()
    fireEvent.press(view.getByTestId('day-sheet-show'))
    expect(onSelectRange).toHaveBeenCalledWith('2026-12-10', '2026-12-14')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('opens on the range already picked', () => {
    const { view } = sheet('2026-12-10', '2026-12-14')
    expect(view.getByTestId('day-sheet-hint').props.children).toBe('Thu, Dec 10 – Mon, Dec 14')
  })

  it("doesn't pick a day past the window, or one already gone", () => {
    const { view, onSelect } = sheet()
    fireEvent.press(view.getByTestId('day-sheet-2027-01-04'))
    fireEvent.press(view.getByTestId('day-sheet-2026-12-03'))
    expect(view.getByTestId('day-sheet-hint').props.children).toBe(FEED_DAY_COPY.hintStart)
    expect(view.getByTestId('day-sheet-2027-01-04').props.accessibilityState).toMatchObject({ disabled: true })
  })

  it('says which days have games, and which are past what we show', () => {
    const { view } = sheet()
    expect(view.getByTestId('day-sheet-2026-12-12').props.accessibilityLabel).toMatch(new RegExp(`, ${FEED_DAY_COPY.games}$`))
    expect(view.getByTestId('day-sheet-2027-01-08').props.accessibilityLabel).toMatch(new RegExp(`, ${FEED_DAY_COPY.notShown}$`))
  })

  it('Any day goes back to today', () => {
    const { view, onSelect } = sheet('2026-12-12')
    fireEvent.press(view.getByTestId('day-sheet-any'))
    expect(onSelect).toHaveBeenCalledWith(TODAY)
  })
})

describe('FeedDayPill', () => {
  it('reads "Any day" until a day is picked, then the day with a clear button', () => {
    const onSelect = jest.fn()
    const any = render(<FeedDayPill today={TODAY} selectedDate={TODAY} rangeEnd={null} markedDates={marks} onSelect={onSelect} onSelectRange={() => {}} />)
    expect(any.getByText(FEED_DAY_COPY.any)).toBeTruthy()
    expect(any.queryByTestId('day-pill-clear')).toBeNull()

    const picked = render(<FeedDayPill today={TODAY} selectedDate="2026-12-12" rangeEnd={null} markedDates={marks} onSelect={onSelect} onSelectRange={() => {}} />)
    expect(picked.getByText(dayPillLabel('2026-12-12'))).toBeTruthy()
    fireEvent.press(picked.getByTestId('day-pill-clear'))
    expect(onSelect).toHaveBeenCalledWith(TODAY)
  })

  it('a range reads both ends, and ✕ goes back to any day', () => {
    const onSelect = jest.fn()
    const range = render(<FeedDayPill today={TODAY} selectedDate="2026-12-10" rangeEnd="2026-12-13" markedDates={marks} onSelect={onSelect} onSelectRange={() => {}} />)
    expect(range.getByText('Thu, Dec 10 – Sun, Dec 13')).toBeTruthy()
    fireEvent.press(range.getByTestId('day-pill-clear'))
    expect(onSelect).toHaveBeenCalledWith(TODAY)
  })

  it('labels a day with its weekday', () => {
    expect(dayPillLabel('2026-12-12')).toBe('Sat, Dec 12')
  })
})
