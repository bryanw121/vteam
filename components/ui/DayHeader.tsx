import { View } from 'react-native'
import { Text } from './Text'
import { shared } from '../../constants'
import { gamesCount } from '../../utils/feedDays'
import type { DayHeaderProps } from '../../types'

/**
 * One day's title over its games (#659): "Sat, Dec 12 · 2 games". The Events feed draws it on
 * phones, and every other list of game cards (Search, Games I played, Games I host, a club's
 * games) uses the same one, so a card under it shows only its time (`underDayHeader`).
 */
export function DayHeader({ label, count, testID, style, onLayout }: DayHeaderProps) {
  return (
    <View style={[shared.dayHeader, style]} onLayout={onLayout}>
      <Text style={shared.dayHeaderTitle} accessibilityRole="header" testID={testID}>{label}</Text>
      {count !== undefined && count > 0 ? <Text style={shared.dayHeaderCount}>{gamesCount(count)}</Text> : null}
    </View>
  )
}
