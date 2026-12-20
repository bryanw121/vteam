import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { theme } from '../../constants'
import { ScreenHeader } from '../ui'
import type { EventsHeaderProps } from '../../types'
import { useSession } from '../../contexts/session'
import { searchPrompt } from '../../constants/copy'
import { cityDate } from '../../utils/cityTime'

/**
 * "OCTOBER 2026 / Events." header. Mobile is exactly `ScreenHeader` (no
 * month kicker: the week strip shows the month); the
 * desktop (sidebar) layout uses a larger title inside the padded scroll area,
 * which ScreenHeader has no size for.
 */
export function EventsHeader({ wide, right, onSearch }: EventsHeaderProps) {
  const { isGuest } = useSession()
  // Mobile has no kicker: the week strip right below names the month it shows. Its search is a
  // pill under the title (v2, #470); wide web searches from the top bar.
  if (!wide) {
    return (
      <>
        <ScreenHeader title="Events" titleDot right={right} />
        {onSearch && (
          <View style={styles.searchRow}>
            <TouchableOpacity
              onPress={onSearch}
              accessibilityRole="button"
              accessibilityLabel={searchPrompt(isGuest)}
              testID="events-search-button"
              style={styles.search}
            >
              <Ionicons name="search-outline" size={18} color={theme.colors.subtext} />
              <Text style={styles.searchText}>{searchPrompt(isGuest)}</Text>
            </TouchableOpacity>
          </View>
        )}
      </>
    )
  }
  const kicker = cityDate(new Date(), { month: 'long', year: 'numeric' })
  return (
    <View style={styles.row}>
      <View>
        <Text style={styles.kicker}>{kicker}</Text>
        <Text style={styles.title} accessibilityRole="header">
          Events<Text style={styles.dot}>.</Text>
        </Text>
      </View>
      {right}
    </View>
  )
}

const styles = StyleSheet.create({
  searchRow: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 16, paddingVertical: theme.spacing.xs,
    // A pill on one line; three lines of big text keep clear of the corners (#605).
    borderRadius: theme.radius.xxl, backgroundColor: theme.colors.card,
  },
  searchText: { flexShrink: 1, fontFamily: theme.fonts.body, fontSize: theme.font.size.base, color: theme.colors.subtext },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 16 },
  kicker: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    fontWeight: '700',
    letterSpacing: 1.3,
    color: theme.colors.subtext,
    textTransform: 'uppercase',
  },
  title: { fontFamily: theme.fonts.display, fontSize: theme.font.heading.hero, lineHeight: 46, letterSpacing: -1.6, color: theme.colors.text, marginTop: 2 },
  dot: { color: theme.colors.primaryText },
})
