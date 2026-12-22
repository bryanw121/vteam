import { View } from 'react-native'
import { Button } from '../Button'
import { NotificationSettingRow } from '../profile/NotificationSettingRow'
import { shared } from '../../constants'
import { PHONE_SETTINGS_COPY } from '../../constants/copy'
import type { PhonePushCardProps } from '../../types'

/**
 * "Push on this phone" in the apps. On only when the player wants push and the phone allows it (Dec 21
 * 2026: it showed the account's choice, so it said on while the phone blocked every notification).
 */
export function PhonePushCard({ wanted, phone, disabled, onChange, onOpenSettings }: PhonePushCardProps) {
  const blocked = phone === 'blocked'
  return (
    <View style={shared.card}>
      <NotificationSettingRow
        label="Push on this phone"
        subtitle={blocked ? PHONE_SETTINGS_COPY.pushBlocked : 'Off: you still see everything in your inbox'}
        icon="notifications-outline"
        value={wanted && !blocked && phone !== 'ask'}
        disabled={disabled || blocked}
        onValueChange={onChange}
        testID="push-all"
      />
      {blocked ? <Button label={PHONE_SETTINGS_COPY.open} variant="secondary" size="touch" onPress={onOpenSettings} testID="push-open-settings" /> : null}
    </View>
  )
}
