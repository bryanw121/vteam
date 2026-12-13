import { Image, Linking, Platform, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from './ui/Text'
import { Button } from './Button'
import { shared, theme } from '../constants'
import type { UpdateRequirement } from '../types'
import { APP_NAME } from '../constants/copy'
import { APP_STORE_URL } from '../constants/appStores'

type Props = { requirement: UpdateRequirement }

const ICON = require('../assets/branding/vteam-app-icon.png')
/** Before the App Store listing is live, iPhone testers update through the TestFlight app. */
const TESTFLIGHT_URL = 'itms-beta://'

/** Where Update sends this install: app_config's store_url, then the listing, then TestFlight on iPhone. */
export function updateDestination(storeUrl: string | null | undefined, os: string = Platform.OS): { url: string; hint: string } | null {
  const url = storeUrl || APP_STORE_URL || (os === 'ios' ? TESTFLIGHT_URL : null)
  if (!url) return null
  const hint = url === TESTFLIGHT_URL ? 'Opens TestFlight' : os === 'android' ? 'Takes you to Google Play' : 'Takes you to the App Store'
  return { url, hint }
}

/**
 * Full-screen block when this install is older than app_config's minimum (Dec 12 2026 look:
 * the app icon, "Time for an update", one button). Nothing else works until they update.
 * The web always serves the newest version, so there it reloads.
 */
export function UpdateRequiredScreen({ requirement }: Props) {
  const insets = useSafeAreaInsets()
  const isWeb = Platform.OS === 'web'
  const destination = isWeb ? null : updateDestination(requirement.storeUrl)

  function handleUpdate() {
    if (isWeb) {
      if (typeof window !== 'undefined') window.location.reload()
      return
    }
    if (destination) void Linking.openURL(destination.url)
  }

  return (
    <View style={[shared.updateRequiredContainer, { paddingTop: insets.top + theme.spacing.lg, paddingBottom: insets.bottom + theme.spacing.lg }]} testID="update-required">
      <View style={shared.updateRequiredMiddle}>
        <Image source={ICON} style={shared.updateRequiredIcon} accessibilityIgnoresInvertColors accessible={false} />
        <Text style={shared.updateRequiredTitle} accessibilityRole="header">Time for an update</Text>
        <Text style={shared.updateRequiredBody}>
          {requirement.message ??
            (isWeb
              ? `A new version of ${APP_NAME} is out. Reload to get it.`
              : `This version of ${APP_NAME} is too old to join games or send messages. Update to keep playing.`)}
        </Text>
      </View>
      <View style={shared.updateRequiredFooter}>
        {(isWeb || destination) && (
          <Button label={isWeb ? 'Reload' : `Update ${APP_NAME}`} onPress={handleUpdate} testID="update-required-open" />
        )}
        {destination ? <Text style={shared.updateRequiredVersion}>{destination.hint}</Text> : null}
        <Text style={shared.updateRequiredVersion}>
          You have {requirement.current}, {APP_NAME} needs {requirement.minimum} or newer
        </Text>
      </View>
    </View>
  )
}
