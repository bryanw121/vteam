import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { shared, theme } from '../../constants'
import type { SearchRowProps } from '../../types'

/** A player, place or club on Search: icon, name, one muted line, chevron. */
export function SearchRow({ icon, name, line, onPress, testID }: SearchRowProps) {
  return (
    <TouchableOpacity onPress={onPress} style={shared.searchResultRow} accessibilityRole="link" accessibilityLabel={[name, line].filter(Boolean).join(', ')} testID={testID}>
      <Ionicons name={icon} size={28} color={theme.colors.primaryText} />
      <View style={{ flex: 1 }}>
        <Text style={shared.body}>{name}</Text>
        {line ? <Text style={shared.caption}>{line}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.colors.subtext} />
    </TouchableOpacity>
  )
}
