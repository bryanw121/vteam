import { Platform, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from './ui/Text'
import { BETA_SITE_COPY } from '../constants/copy'
import { theme } from '../constants/theme'

/** Above the phone tab bar and the create button, like the server status bar. */
const BOTTOM_CLEARANCE = 96

/** Set only by `scripts/vercel-stage.mjs` for the beta site's build (beta.vteamvolleyball.com). */
export const isBetaSite = (): boolean => process.env.EXPO_PUBLIC_SITE_STAGE === 'beta'

/**
 * A small label on every screen of the beta site, so nobody mistakes its test data for the
 * real app. Never takes a tap (pointerEvents none). Mounted once in `app/(app)/_layout.tsx`.
 */
export function BetaSiteBadge() {
  const insets = useSafeAreaInsets()
  if (!isBetaSite()) return null
  return (
    <View
      pointerEvents="none"
      testID="beta-site-badge"
      style={{
        position: Platform.OS === 'web' ? ('fixed' as 'absolute') : 'absolute',
        left: theme.spacing.sm,
        bottom: insets.bottom + BOTTOM_CLEARANCE,
        zIndex: 8999,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        borderRadius: theme.radius.sm,
        borderWidth: 1,
        borderColor: theme.colors.warning,
        backgroundColor: theme.colors.toastWarningBg,
      }}
    >
      <Text style={{ fontSize: theme.font.size.xs, fontWeight: theme.font.weight.semibold, color: theme.colors.text }}>
        {BETA_SITE_COPY.badge}
      </Text>
    </View>
  )
}
