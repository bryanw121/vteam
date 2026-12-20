import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, useWrappingRow } from '../ui/Text'
import { Spinner } from '../ui/Spinner'
import { Button } from '../Button'
import { ClubPaint } from './ClubPaint'
import { shared, theme } from '../../constants'
import { CLUB_STYLE_COPY } from '../../constants/clubStyleCopy'
import { readImagePixels } from '../../lib/imagePixels'
import { CLUB_LAYOUTS, MAX_CLUB_COLORS, clubStyleOf, type ClubLayout } from '../../utils/clubStyle'
import { STANDARD_CLUB_COLORS, paletteFromPixels, swapColors } from '../../utils/clubPalette'
import { hitSquare } from '../../utils/hitArea'

type Props = {
  club: { name: string; colors?: string[] | null; color_layout?: string | null }
  /** The club picture, resolved: its colors are offered first. */
  avatarUri: string | null
  saving: boolean
  onSave: (colors: string[] | null, layout: ClubLayout) => void
}

const SWATCH = 36

/**
 * Club colors (Dec 5 2026): up to three, in order (tap two to swap; 1 is the main color, where
 * names sit), picked from the club picture or the standard set, and a layout, with a preview of a
 * game card. Every color offered is already readable under white text (utils/clubStyle).
 */
export function ClubStyleEditor({ club, avatarUri, saving, onSave }: Props) {
  const saved = clubStyleOf(club)
  const [colors, setColors] = useState<string[]>(saved?.colors ?? [])
  const [layout, setLayout] = useState<ClubLayout>(saved?.layout ?? 'solid')
  const [selected, setSelected] = useState<number | null>(null)
  const [fromPicture, setFromPicture] = useState<string[] | null>(null)
  const [reading, setReading] = useState(false)
  const [more, setMore] = useState(false)
  // Two layouts to a line with bigger text, so their names don't run into each other (#605).
  const wraps = useWrappingRow(0)

  useEffect(() => {
    if (!avatarUri) { setFromPicture([]); return }
    let cancelled = false
    setReading(true)
    void readImagePixels(avatarUri).then(pixels => {
      if (cancelled) return
      const found = pixels ? paletteFromPixels(pixels) : []
      setFromPicture(found)
      setReading(false)
      // A first pick from the picture: its main color, one tap from done.
      setColors(c => (c.length === 0 && found.length ? [found[0]] : c))
    })
    return () => { cancelled = true }
  }, [avatarUri])

  const tapChosen = (i: number) => {
    if (selected === null) { setSelected(i); return }
    setColors(c => swapColors(c, selected, i))
    setSelected(null)
  }
  const add = (hex: string) => {
    setSelected(null)
    setColors(c => (c.includes(hex) || c.length >= MAX_CLUB_COLORS ? c : [...c, hex]))
  }
  const remove = (i: number) => {
    setSelected(null)
    setColors(c => c.filter((_, k) => k !== i))
  }
  const offered = (fromPicture ?? []).filter(c => !colors.includes(c))
  const standard = STANDARD_CLUB_COLORS.filter(c => !colors.includes(c))

  return (
    <View style={[shared.card, { gap: theme.spacing.md, marginBottom: theme.spacing.md }]} testID="club-style-editor">
      <Text style={shared.subheading}>{CLUB_STYLE_COPY.title}</Text>

      <View style={{ gap: theme.spacing.xs }}>
        <Text style={shared.label}>{CLUB_STYLE_COPY.yourColors}</Text>
        {colors.length === 0 ? (
          <Text style={shared.caption}>{CLUB_STYLE_COPY.none}</Text>
        ) : (
          <View style={styles.row}>
            {colors.map((c, i) => (
              <View key={c} style={styles.chosen}>
                <Pressable
                  testID={`club-color-${i + 1}`}
                  accessibilityRole="button"
                  accessibilityLabel={CLUB_STYLE_COPY.colorLabel(i + 1)}
                  accessibilityState={{ selected: selected === i }}
                  onPress={() => tapChosen(i)}
                  style={hitSquare(SWATCH)}
                >
                  <View style={[styles.swatch, { backgroundColor: c }, selected === i && styles.picked]}>
                    <Text style={styles.number} maxFontSizeMultiplier={1}>{String(i + 1)}</Text>
                  </View>
                </Pressable>
                <Pressable testID={`club-color-remove-${i + 1}`} onPress={() => remove(i)} accessibilityRole="button" accessibilityLabel={CLUB_STYLE_COPY.removeLabel(i + 1)} style={hitSquare(20)}>
                  <Ionicons name="close-circle" size={20} color={theme.colors.subtext} />
                </Pressable>
              </View>
            ))}
          </View>
        )}
        {colors.length > 1 && <Text style={shared.caption}>{selected === null ? CLUB_STYLE_COPY.swapHint : CLUB_STYLE_COPY.swapNow}</Text>}
      </View>

      {colors.length < MAX_CLUB_COLORS && (
        <View style={{ gap: theme.spacing.xs }}>
          <Text style={shared.label}>{CLUB_STYLE_COPY.fromPicture}</Text>
          {reading ? (
            <View style={styles.row}><Spinner size="small" label={CLUB_STYLE_COPY.finding} /><Text style={shared.caption}>{CLUB_STYLE_COPY.finding}</Text></View>
          ) : offered.length ? (
            <View style={styles.row} testID="club-colors-from-picture">
              {offered.map(c => <Swatch key={c} hex={c} onPress={() => add(c)} />)}
            </View>
          ) : (
            <Text style={shared.caption}>{avatarUri ? CLUB_STYLE_COPY.noneInPicture : CLUB_STYLE_COPY.addPicture}</Text>
          )}
          {more ? (
            <View style={styles.row} testID="club-colors-standard">
              {standard.map(c => <Swatch key={c} hex={c} onPress={() => add(c)} />)}
            </View>
          ) : (
            <Pressable onPress={() => setMore(true)} accessibilityRole="button" testID="club-colors-more" style={styles.more}>
              <Text style={styles.moreText}>{CLUB_STYLE_COPY.more}</Text>
            </Pressable>
          )}
        </View>
      )}

      {colors.length > 1 && (
        <View style={{ gap: theme.spacing.xs }}>
          <Text style={shared.label}>{CLUB_STYLE_COPY.layout}</Text>
          <View style={[styles.layouts, wraps.row]} role="radiogroup" aria-label={CLUB_STYLE_COPY.layout}>
            {CLUB_LAYOUTS.map(l => (
              <Pressable
                key={l}
                testID={`club-layout-${l}`}
                onPress={() => setLayout(l)}
                role="radio"
                aria-checked={layout === l}
                accessibilityLabel={CLUB_STYLE_COPY.layouts[l]}
                style={[styles.layoutCell, wraps.row && styles.layoutHalf]}
              >
                <View style={[styles.layoutTile, layout === l && styles.picked]}><ClubPaint colors={colors} layout={l} /></View>
                <Text style={styles.layoutName}>{CLUB_STYLE_COPY.layouts[l]}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {colors.length > 0 && (
        <View style={styles.preview} testID="club-style-preview">
          <View style={styles.previewBand}>
            <ClubPaint colors={colors} layout={layout} />
            <Text style={styles.previewName}>{club.name}</Text>
          </View>
          <View style={{ padding: theme.spacing.sm }}>
            <Text style={styles.previewTitle}>{CLUB_STYLE_COPY.previewTitle}</Text>
            <Text style={shared.caption}>{CLUB_STYLE_COPY.previewNote}</Text>
          </View>
        </View>
      )}

      <Button
        testID="club-style-save"
        label={CLUB_STYLE_COPY.save}
        loading={saving}
        needsConnection="label"
        onPress={() => onSave(colors.length ? colors : null, colors.length > 1 ? layout : 'solid')}
      />
    </View>
  )
}

function Swatch({ hex, onPress }: { hex: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={CLUB_STYLE_COPY.addLabel} testID={`club-swatch-${hex.slice(1)}`} style={hitSquare(SWATCH)}>
      <View style={[styles.swatch, { backgroundColor: hex }]} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.sm },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: SWATCH / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  picked: { borderColor: theme.colors.text },
  number: { color: theme.colors.white, fontSize: theme.font.size.sm, fontWeight: theme.font.weight.bold },
  more: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  moreText: { color: theme.colors.primaryText, fontSize: theme.font.size.smd, fontWeight: theme.font.weight.semibold },
  layouts: { flexDirection: 'row', gap: theme.spacing.sm },
  layoutCell: { flex: 1, alignItems: 'center', gap: 4, minHeight: 44 },
  layoutHalf: { flexGrow: 1, flexShrink: 1, flexBasis: '45%' },
  layoutTile: { width: '100%', height: 40, borderRadius: theme.radius.sm, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  layoutName: { fontSize: theme.font.size.sm, color: theme.colors.subtext },
  preview: { borderRadius: theme.radius.md, overflow: 'hidden', backgroundColor: theme.colors.background },
  previewBand: { minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.spacing.sm, paddingVertical: theme.spacing.xs },
  previewName: { color: theme.colors.white, fontSize: theme.font.size.smd, fontWeight: theme.font.weight.semibold },
  previewTitle: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.bold, color: theme.colors.text },
})
