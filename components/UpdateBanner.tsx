import { View } from 'react-native'
import { Text } from './ui/Text'
import { IconButton } from './ui/IconButton'
import { Button } from './Button'
import { shared } from '../constants'
import { APP_NAME } from '../constants/copy'
import { openExternalUrl } from '../lib/openExternalUrl'
import type { StoreUpdate } from '../types'

type Props = { update: StoreUpdate | null; onDismiss: () => void; style?: object }

/**
 * Top of Events on iPhone when the App Store has a newer version (Dec 12 2026): Update opens the
 * listing, ✕ hides it until the next version. Draws like OneTimeBanner so banners look one way.
 * The screen passes what useStoreUpdate returns (components only render).
 */
export function UpdateBanner({ update, onDismiss, style }: Props) {
  if (!update) return null
  return (
    <View style={[shared.oneTimeBanner, shared.updateBanner, style]} accessibilityRole="summary" testID="update-banner">
      <View style={shared.oneTimeBannerText}>
        <Text style={shared.oneTimeBannerTitle}>New version of {APP_NAME}</Text>
        <Text style={shared.oneTimeBannerBody}>Update for the newest features and fixes.</Text>
      </View>
      <Button label="Update" size="touch" fullWidth={false} onPress={() => void openExternalUrl(update.url)} testID="update-banner-open" />
      <IconButton icon="close" label="Not now" size={44} onPress={onDismiss} testID="update-banner-dismiss" />
    </View>
  )
}
