import { View, type StyleProp, type ViewStyle } from 'react-native'
import { Text } from './Text'
import { shared } from '../../constants'
import { TIGHT_TEXT_SCALE } from '../../constants/textSize'
import { badgeLabel } from '../../utils/navShell'

type Props = {
  count: number
  /** `sm` over a nav icon (tab bar, sidebar), `md` in a list row (Chat). */
  size?: 'sm' | 'md'
  testID?: string
  style?: StyleProp<ViewStyle>
}

/** The pink unread count (#426): the same pip on the phone tab bar, the desktop sidebar and the chat list. */
export function UnreadPip({ count, size = 'md', testID, style }: Props) {
  const label = badgeLabel(count)
  if (!label) return null
  return (
    <View testID={testID} style={[shared.unreadPip, size === 'sm' && shared.unreadPipSm, style]}>
      <Text style={shared.unreadPipText} maxFontSizeMultiplier={TIGHT_TEXT_SCALE}>{label}</Text>
    </View>
  )
}
