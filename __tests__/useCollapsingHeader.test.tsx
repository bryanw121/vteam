import { Animated, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { act, renderHook } from '@testing-library/react-native'

import { useCollapsingHeader } from '../hooks/feed/useCollapsingHeader'

/**
 * The Events header changes height while the feed is scrolled: the update banner arrives, a notice is
 * dismissed. The slide was rebuilt from the raw scroll offset then, so mid-feed a showing header
 * vanished, and screen readers were told it was still there (Dec 19 2026).
 */
type Handler = (e: NativeSyntheticEvent<NativeScrollEvent>) => void
type Mapping = [{ nativeEvent: { contentOffset: { y: Animated.Value } } }]
type Readable = { __getValue(): number }

const layout = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 375, height } } }) as LayoutChangeEvent

// On a phone the native side writes the scroll into the value; there is none here, so do both by hand.
beforeEach(() => {
  jest.spyOn(Animated, 'event').mockImplementation(((map: Mapping, config: { listener: Handler }) => (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    map[0].nativeEvent.contentOffset.y.setValue(e.nativeEvent.contentOffset.y)
    config.listener(e)
  }) as unknown as typeof Animated.event)
})
afterEach(() => { jest.restoreAllMocks() })

function setup() {
  const { result } = renderHook(() => useCollapsingHeader())
  const scrollTo = (y: number) => act(() => {
    const onScroll = result.current.listProps.onScroll as unknown as Handler
    onScroll({ nativeEvent: { contentOffset: { x: 0, y } } } as NativeSyntheticEvent<NativeScrollEvent>)
  })
  const resize = (h: number) => act(() => { result.current.onHeaderLayout(layout(h)) })
  // Points of the header drawn off the top, and what screen readers are told.
  const drawn = () => -(result.current.translateY as unknown as Readable).__getValue()
  return { result, scrollTo, resize, drawn }
}

it('a header showing mid-feed stays when its height changes', () => {
  const { result, scrollTo, resize, drawn } = setup()
  resize(200)
  scrollTo(1500)
  expect(drawn()).toBe(200)
  scrollTo(1200)
  expect(drawn()).toBeCloseTo(0)
  resize(260)
  expect(drawn()).toBeCloseTo(0)
  expect(result.current.away).toBe(false)
  // And it still follows the scroll, all the way.
  scrollTo(1300)
  expect(drawn()).toBe(100)
  scrollTo(1600)
  expect(drawn()).toBe(260)
  expect(result.current.away).toBe(true)
})

it('a header away mid-feed stays away when its height changes, and comes back on a scroll up', () => {
  const { result, scrollTo, resize, drawn } = setup()
  resize(200)
  scrollTo(1500)
  resize(260)
  expect(drawn()).toBe(260)
  expect(result.current.away).toBe(true)
  scrollTo(1460)
  expect(drawn()).toBe(220)
  expect(result.current.away).toBe(false)
})
