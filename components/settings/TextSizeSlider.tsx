import React, { useMemo, useRef, useState } from 'react'
import { PanResponder, Platform, Pressable, View } from 'react-native'
import type { LayoutChangeEvent } from 'react-native'
import { Text } from '../ui/Text'
import { shared, TEXT_SIZE_OPTIONS } from '../../constants'
import { indexOfSize, keyStop, sizeAt, stopAt } from '../../utils/textSizeSlider'
import type { TextSizeId } from '../../types'

type Props = {
  value: TextSizeId
  /** While the finger moves: the preview follows. */
  onPreview: (size: TextSizeId) => void
  /** On release, a tap or a key: the app takes the size. */
  onChange: (size: TextSizeId) => void
}

/**
 * Settings → Display's text size (#605): small A — a track with a stop per size — big A. Drag or
 * tap a stop; the preview card follows the finger and the app takes the size on release. A
 * screen reader hears the size's name ("Huge"), and arrow keys step on the web. Each stop keeps
 * `text-size-<id>` so tests and checks can pick a size directly.
 */
export function TextSizeSlider({ value, onPreview, onChange }: Props) {
  const [width, setWidth] = useState(0)
  const [drag, setDrag] = useState<number | null>(null)
  const index = drag ?? indexOfSize(value)
  const last = TEXT_SIZE_OPTIONS.length - 1
  const state = useRef({ width: 0, start: 0, index: 0 })
  state.current.width = width

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: e => {
      state.current.start = e.nativeEvent.locationX
      const i = stopAt(state.current.start, state.current.width)
      state.current.index = i
      setDrag(i)
      onPreview(sizeAt(i))
    },
    onPanResponderMove: (_e, g) => {
      const i = stopAt(state.current.start + g.dx, state.current.width)
      if (i !== state.current.index) {
        state.current.index = i
        setDrag(i)
        onPreview(sizeAt(i))
      }
    },
    onPanResponderRelease: () => {
      setDrag(null)
      onChange(sizeAt(state.current.index))
    },
    onPanResponderTerminate: () => {
      setDrag(null)
      onChange(sizeAt(state.current.index))
    },
  }), [onPreview, onChange])

  const fill = last > 0 ? (index / last) * 100 : 0
  const label = TEXT_SIZE_OPTIONS[index]?.label ?? ''

  return (
    <View style={shared.textSizeSlider}>
      <Text style={shared.textSizeEndSmall} maxFontSizeMultiplier={1} accessibilityElementsHidden importantForAccessibility="no">A</Text>
      <View
        style={shared.textSizeTrackArea}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        // Phones: one adjustable control (swipe up / down in VoiceOver). Web: the stops are radios
        // in a radiogroup, and arrow keys from any of them step the size.
        {...(Platform.OS === 'web' ? {} : {
          accessible: true,
          accessibilityLabel: 'Text size',
          accessibilityRole: 'adjustable' as const,
          accessibilityValue: { text: label },
          accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
          onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) => onChange(sizeAt(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))),
        })}
        // web: arrow keys, Home and End step through the sizes
        {...({ onKeyDown: (e: { key: string; preventDefault: () => void }) => {
          const next = keyStop(e.key, index)
          if (next === null) return
          e.preventDefault()
          onChange(sizeAt(next))
        } } as object)}
        testID="text-size-slider"
        {...responder.panHandlers}
      >
        <View style={shared.textSizeTrack} pointerEvents="none">
          <View style={[shared.textSizeTrackFill, { width: `${fill}%` }]} />
        </View>
        {TEXT_SIZE_OPTIONS.map((opt, i) => {
          const selected = i === index
          return (
            <Pressable
              key={opt.id}
              onPress={() => onChange(opt.id)}
              role="radio"
              aria-checked={opt.id === value}
              aria-label={opt.label}
              testID={`text-size-${opt.id}`}
              // Touches and clicks fall through to the track, which owns taps and drags alike, so a
              // drag that starts on a stop still slides; keyboard and screen readers still reach the stop.
              style={[shared.textSizeStopHit, { left: `${last > 0 ? (i / last) * 100 : 0}%`, pointerEvents: 'none' }]}
            >
              <View style={[shared.textSizeStop, i <= index && shared.textSizeStopOn, selected && shared.textSizeThumb]} />
            </Pressable>
          )
        })}
      </View>
      <Text style={shared.textSizeEndBig} maxFontSizeMultiplier={1} accessibilityElementsHidden importantForAccessibility="no">A</Text>
    </View>
  )
}

/** The size's name under the slider: "Extra large · 130%". */
export function textSizeCaption(size: TextSizeId): string {
  const opt = TEXT_SIZE_OPTIONS.find(o => o.id === size)
  return opt ? `${opt.label} · ${Math.round(opt.scale * 100)}%` : ''
}
