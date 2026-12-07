import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { clubShares, type ClubLayout } from '../../utils/clubStyle'

/**
 * A club's colors in its layout (Dec 5 2026), filling its parent, drawn with plain Views (no
 * gradient library: feed cards are on every first screen, and the startup budget counts it).
 * Solid: one color. Stripes: side by side. Bands: stacked. Diagonal: the later colors as slanted
 * bands from the top edge to the right. The first color is always the largest; text sits on it.
 */
export function ClubPaint({ colors, layout, style }: { colors: string[]; layout: ClubLayout; style?: StyleProp<ViewStyle> }) {
  const list = colors.length ? colors : []
  if (list.length === 0) return null
  const shares = clubShares(list.length, layout)
  if (layout === 'stripes' || layout === 'bands') {
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { flexDirection: layout === 'stripes' ? 'row' : 'column' }, style]}>
        {list.map((c, i) => <View key={`${c}-${i}`} style={{ flex: shares[i], backgroundColor: c }} />)}
      </View>
    )
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: list[0], overflow: 'hidden' }, style]}>
      {layout === 'diagonal' && list.slice(1).map((c, k) => {
        // Each later color starts further along the diagonal (in % of the box).
        const start = shares.slice(0, k + 1).reduce((a, b) => a + b, 0) * 100
        return (
          // A slanted band from `start` along the top edge to the right side: skewed from its top-left
          // corner, so its left edge leans the same way on any box shape (a card or a cover).
          <View
            key={`${c}-${k}`}
            style={{ position: 'absolute', left: `${start}%`, top: 0, bottom: 0, width: '200%', backgroundColor: c, transformOrigin: 'top left', transform: [{ skewX: '-35deg' }] }}
          />
        )
      })}
    </View>
  )
}
