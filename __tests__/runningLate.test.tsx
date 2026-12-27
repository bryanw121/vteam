/**
 * Running late (#800): the rules for when a player may say it and how long their roster card shows
 * it, the game page's card, and the hook's write (optimistic, put back on a refusal, toast).
 */
import React from 'react'
import { act, fireEvent, render, renderHook } from '@testing-library/react-native'
import { RUNNING_LATE_COPY } from '../constants/copy'
import type { EventData, RunningLateModel } from '../types'

const mockSetLate = jest.fn()
const mockToastError = jest.fn()
jest.mock('../hooks/event/actions/api', () => ({ setRunningLate: (...a: unknown[]) => mockSetLate(...a) }))
jest.mock('../lib/toast', () => ({ ...jest.requireActual('../lib/toast'), toast: { show: jest.fn(), error: (...a: unknown[]) => mockToastError(...a) } }))
jest.mock('../hooks/event/telemetry', () => ({ reportEventError: jest.fn(), eventBreadcrumb: jest.fn() }))
jest.mock('../hooks/useNeedsConnection', () => ({ useNeedsConnection: () => false }))

import { canSayLate, lateMinutesByUser, shownLateMinutes, LATE_MINUTES } from '../hooks/event/rules'
import { RunningLateCard } from '../components/event/RunningLateCard'
import { useRunningLate } from '../hooks/event/useRunningLate'

const H = 60 * 60 * 1000
const START = Date.parse('2026-12-28T01:00:00Z')

describe('canSayLate', () => {
  const base = { startMs: START, cancelled: false, isAttending: true, isCreator: false }
  it('opens 2 hours before the start and closes 30 minutes after it', () => {
    expect(canSayLate({ ...base, now: START - 2 * H - 1 })).toBe(false)
    expect(canSayLate({ ...base, now: START - 2 * H })).toBe(true)
    expect(canSayLate({ ...base, now: START + 30 * 60_000 })).toBe(true)
    expect(canSayLate({ ...base, now: START + 30 * 60_000 + 1 })).toBe(false)
  })
  it('is only for players who are going, never the host, never a cancelled game', () => {
    const now = START - H
    expect(canSayLate({ ...base, now, isAttending: false })).toBe(false)
    expect(canSayLate({ ...base, now, isCreator: true })).toBe(false)
    expect(canSayLate({ ...base, now, cancelled: true })).toBe(false)
  })
  it('offers the minutes the server accepts', () => {
    expect(LATE_MINUTES).toEqual([5, 10, 15, 30])
  })
})

describe('shownLateMinutes', () => {
  const said = { late_minutes: 10, late_at: '2026-12-28T00:30:00Z' }
  it('shows until 30 minutes after they said they would come', () => {
    expect(shownLateMinutes(said, START, START)).toBe(10)
    expect(shownLateMinutes(said, START, START + 40 * 60_000)).toBe(10)
    expect(shownLateMinutes(said, START, START + 40 * 60_000 + 1)).toBeNull()
  })
  it('shows nothing before the window, without a note, or for an older cached row', () => {
    expect(shownLateMinutes(said, START, START - 3 * H)).toBeNull()
    expect(shownLateMinutes({ late_minutes: null, late_at: null }, START, START)).toBeNull()
    expect(shownLateMinutes({}, START, START)).toBeNull()
  })
  it('maps every attending row that shows one', () => {
    const map = lateMinutesByUser([{ user_id: 'a', ...said }, { user_id: 'b' }], START, START)
    expect([...map]).toEqual([['a', 10]])
  })
})

describe('RunningLateCard', () => {
  const model = (over: Partial<RunningLateModel> = {}): RunningLateModel =>
    ({ minutes: null, hostName: 'Maya', saving: false, choose: jest.fn(), undo: jest.fn(), ...over })

  it('asks, offers four chips and sends the picked minutes', () => {
    const m = model()
    const { getByText, getByTestId, queryByTestId } = render(<RunningLateCard model={m} />)
    expect(getByText(RUNNING_LATE_COPY.title)).toBeTruthy()
    expect(getByText(RUNNING_LATE_COPY.prompt('Maya'))).toBeTruthy()
    for (const n of [5, 10, 15, 30]) expect(getByTestId(`running-late-${n}`)).toBeTruthy()
    expect(queryByTestId('running-late-undo')).toBeNull()
    fireEvent.press(getByTestId('running-late-10'))
    expect(m.choose).toHaveBeenCalledWith(10)
  })

  it('once said: the chip is picked and "Sent to Maya · Undo" takes it back', () => {
    const m = model({ minutes: 15 })
    const { getByText, getByTestId } = render(<RunningLateCard model={m} />)
    expect(getByTestId('running-late-15').props.accessibilityState).toMatchObject({ checked: true })
    expect(getByText(`${RUNNING_LATE_COPY.sent('Maya')} · `)).toBeTruthy()
    fireEvent.press(getByTestId('running-late-undo'))
    expect(m.undo).toHaveBeenCalled()
  })
})

describe('useRunningLate', () => {
  const now = Date.parse('2026-12-28T00:00:00Z')
  const eventAt = (startMs: number, over: Record<string, unknown> = {}) => ({
    id: 'g1', event_date: new Date(startMs).toISOString().replace('Z', '').replace(/\.\d+$/, ''), cancelled_at: null, created_by: 'host',
    profiles: { id: 'host', first_name: 'Maya', last_name: 'Chen', username: 'maya' }, event_attendees: [], ...over,
  })
  const data = (event: object, rows: object[] = [{ user_id: 'me', status: 'attending' }]) =>
    ({ id: 'g1', userId: 'me', event, roster: { attendingRows: rows } } as unknown as EventData)

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(now)
    mockSetLate.mockReset()
    mockToastError.mockReset()
  })
  afterEach(() => jest.useRealTimers())

  it('is null outside the window, for the host and for someone not going', () => {
    expect(renderHook(() => useRunningLate(data(eventAt(now + 3 * H)), true)).result.current).toBeNull()
    expect(renderHook(() => useRunningLate(data(eventAt(now + H, { created_by: 'me' })), true)).result.current).toBeNull()
    expect(renderHook(() => useRunningLate(data(eventAt(now + H)), false)).result.current).toBeNull()
  })

  it('names the host and sends the minutes; the same chip again sends nothing', async () => {
    mockSetLate.mockResolvedValue(undefined)
    const { result } = renderHook(() => useRunningLate(data(eventAt(now + H), [{ user_id: 'me', status: 'attending', late_minutes: 5 }]), true))
    expect(result.current?.hostName).toBe('Maya')
    expect(result.current?.minutes).toBe(5)
    await act(async () => { result.current?.choose(5) })
    expect(mockSetLate).not.toHaveBeenCalled()
    await act(async () => { result.current?.choose(10) })
    expect(mockSetLate).toHaveBeenCalledWith('g1', 10)
    await act(async () => { result.current?.undo() })
    expect(mockSetLate).toHaveBeenLastCalledWith('g1', null)
  })

  it('a refusal says so with the server\'s words', async () => {
    const refusal = Object.assign(new Error("You can say you're late from 2 hours before the start."), { code: 'P0001' })
    mockSetLate.mockRejectedValue(refusal)
    const { result } = renderHook(() => useRunningLate(data(eventAt(now + H)), true))
    await act(async () => { result.current?.choose(10) })
    expect(mockToastError).toHaveBeenCalledWith(RUNNING_LATE_COPY.failed, refusal)
  })
})
