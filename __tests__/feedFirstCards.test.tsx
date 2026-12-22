import { Platform } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'
import { useDrawRest } from '../hooks/feed/useDrawRest'
import { FIRST_CARDS, FIRST_DAYS, firstCardCount, firstCards, firstDayCount } from '../utils/firstCards'
import { clearScrollMemory, rememberScroll } from '../utils/scrollMemory'
import { scrollToMoving } from '../utils/scrollToMoving'
import type { EventWithDetails, FeedDaySection } from '../types'

/**
 * The web's Events feed draws the cards that fill the window, then the rest once those are painted (Dec 21
 * 2026). The browser half, at the feed's real size, is scripts/shots/feed-size-flow.mjs.
 */
const day = (date: string, n: number): FeedDaySection =>
  ({ date, data: Array.from({ length: n }, (_, i) => ({ id: `${date}-${i}` }) as EventWithDetails), hiddenCount: 0, revealed: false })

describe('what is drawn first', () => {
  it('a phone: enough cards for its window, never fewer than 8', () => {
    expect(firstCardCount(640)).toBeGreaterThanOrEqual(FIRST_CARDS)
    expect(firstCardCount(1180) * 90).toBeGreaterThan(1180)
  })
  it('cuts the last day short but keeps its section whole, so its header counts every game', () => {
    const got = firstCards([day('a', 5), day('b', 6), day('c', 2)], 8)
    expect(got.map(d => [d.section.date, d.section.data.length, d.shown.length])).toEqual([['a', 5, 5], ['b', 6, 3]])
  })
  it('everything, untouched, once the rest is drawn', () => {
    const sections = [day('a', 5), day('b', 6)]
    expect(firstCards(sections, Infinity).map(d => d.shown)).toEqual(sections.map(s => s.data))
  })
  it('desktop: four days, more when they are thin or the window is tall', () => {
    const busy = Array.from({ length: 20 }, () => ({ data: [1, 2, 3, 4, 5, 6] }))
    const thin = Array.from({ length: 20 }, () => ({ data: [1] }))
    expect(firstDayCount(busy, 4, 860)).toBe(FIRST_DAYS)
    expect(firstDayCount(thin, 4, 1400)).toBeGreaterThanOrEqual(10)
    expect(firstDayCount(thin.slice(0, 2), 4, 1400)).toBe(2)
  })
})

describe('when the rest is drawn', () => {
  const os = Platform.OS
  const use = (p: { ready: boolean; now: boolean }) => renderHook((q: typeof p) => useDrawRest({ ...q, memoryKey: 'tab:events' }), { initialProps: p })
  beforeEach(() => {
    jest.useFakeTimers()
    clearScrollMemory()
    Platform.OS = 'web'
    global.requestAnimationFrame = ((cb: FrameRequestCallback) => setTimeout(() => cb(0), 16)) as unknown as typeof requestAnimationFrame
    global.cancelAnimationFrame = ((id: number) => clearTimeout(id)) as typeof cancelAnimationFrame
  })
  afterEach(() => { Platform.OS = os; jest.useRealTimers() })

  it('after the first cards have been painted, not before the games are there', () => {
    const h = use({ ready: false, now: false })
    act(() => { jest.advanceTimersByTime(5000) })
    expect(h.result.current).toBe(false)
    h.rerender({ ready: true, now: false })
    expect(h.result.current).toBe(false)
    act(() => { jest.advanceTimersByTime(50) })
    expect(h.result.current).toBe(true)
  })
  it('at once when Back is about to put an offset back, or a day further down was linked or picked', () => {
    expect(use({ ready: true, now: true }).result.current).toBe(true)
    const h = use({ ready: true, now: false })
    expect(h.result.current).toBe(false)
    h.rerender({ ready: true, now: true })
    expect(h.result.current).toBe(true)
    rememberScroll('tab:events', 900)
    expect(use({ ready: false, now: false }).result.current).toBe(true)
  })
  it('from the start in the phone apps, whose list draws a few at a time itself', () => {
    Platform.OS = 'ios'
    expect(use({ ready: false, now: false }).result.current).toBe(true)
  })
})

describe('scrolling to a day whose place still moves', () => {
  let frames: (() => void)[]
  let listeners: Record<string, () => void>
  const frame = () => { const now = frames; frames = []; now.forEach(f => f()) }
  const w = globalThis as unknown as Record<string, unknown>
  const saved = { window: w.window, raf: w.requestAnimationFrame }
  beforeEach(() => {
    frames = []; listeners = {}
    w.requestAnimationFrame = (cb: () => void) => frames.push(cb)
    w.window = { addEventListener: (e: string, f: () => void) => { listeners[e] = f }, removeEventListener: (e: string) => { delete listeners[e] } }
  })
  afterEach(() => { w.window = saved.window; w.requestAnimationFrame = saved.raf })

  it('aims again when the cards above it grow, and leaves the page to a player who scrolls', () => {
    let top = 6643
    const el = { isConnected: true, getBoundingClientRect: () => ({ top }) } as unknown as HTMLElement
    const went: number[] = []
    scrollToMoving(el, () => 0, t => went.push(t))
    frame()
    expect(went).toEqual([6643])
    top = 7214
    frame(); frame()
    expect(went).toEqual([6643, 7214])
    listeners.touchstart()
    top = 9000
    frame()
    expect(went).toEqual([6643, 7214])
    expect(Object.keys(listeners)).toEqual([])
  })
})
