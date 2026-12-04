import React, { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { theme } from '../../constants'

const GAP = 7
const LINE = 2

type Props = { radius?: number }

/**
 * Diagonal stripes filling the parent: "past what we show" on the Events calendars and at the
 * end of the feed (the feed window, `utils/feedWindow.ts`). Plain Views, no SVG library, so the
 * first screen downloads nothing extra. Purely visual (hidden from screen readers): the element it
 * sits in says what it means.
 */
export function Hatch({ radius = 0 }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 })
  const diag = Math.ceil(Math.hypot(size.w, size.h))
  const count = diag > 0 ? Math.ceil(diag / GAP) + 1 : 0
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={e => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: radius }]}
    >
      {count > 0 && (
        <View
          style={{
            position: 'absolute',
            width: diag,
            height: diag,
            left: (size.w - diag) / 2,
            top: (size.h - diag) / 2,
            flexDirection: 'row',
            gap: GAP - LINE,
            transform: [{ rotate: '45deg' }],
          }}
        >
          {Array.from({ length: count }, (_, i) => (
            <View key={i} style={{ width: LINE, height: diag, backgroundColor: theme.colors.border }} />
          ))}
        </View>
      )}
    </View>
  )
}
