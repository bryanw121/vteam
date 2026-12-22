import { Linking, Platform } from 'react-native'
import { PHONE_SETTINGS_COPY } from '../constants/copy'
import type { ToastAction } from '../types'

/** VTeam's own page in the phone's Settings, where a refused permission is turned back on. */
export function openPhoneSettings(): void {
  void Linking.openSettings().catch(() => {})
}

/** "Open settings" for a message saying the phone refused something. Browsers have no such page. */
export function phoneSettingsAction(): ToastAction | undefined {
  return Platform.OS === 'web' ? undefined : { label: PHONE_SETTINGS_COPY.open, onPress: openPhoneSettings }
}
