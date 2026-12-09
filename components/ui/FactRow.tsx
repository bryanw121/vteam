import type { ReactNode } from 'react'
import { View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from './Text'
import { shared, theme } from '../../constants'
import type { IoniconName } from '../../types'

/**
 * A small tinted square with an icon: each fact's colour, so the eye finds it without reading.
 * The event page's When / Where / Who's in and the outside sheets' rows all use it (#624).
 */
export function IconTile({ icon, color, label }: { icon: IoniconName; color: string; label?: string }) {
  return (
    <View style={[shared.evIconTile, { backgroundColor: color + '1F' }]} accessibilityLabel={label}>
      <Ionicons name={icon} size={18} color={color} />
    </View>
  )
}

/**
 * One fact in an outside game's sheet (#624): an icon tile in the fact's colour (When
 * `primaryText`, Where `cool`, Price `success`, a warning `warning`), the line, an optional
 * second line, and anything under it (Directions, the Also on dates).
 */
export function FactRow({ icon, color = theme.colors.primaryText, main, sub, mainColor, children, testID }: {
  icon: IoniconName
  color?: string
  main: string
  sub?: string | null
  mainColor?: string
  children?: ReactNode
  testID?: string
}) {
  return (
    <View style={shared.sessionSheetRow} testID={testID}>
      <IconTile icon={icon} color={color} />
      <View style={{ flex: 1, minWidth: 0, justifyContent: 'center', minHeight: 32 }}>
        <Text style={[shared.sessionSheetRowMain, mainColor ? { color: mainColor } : null]}>{main}</Text>
        {sub ? <Text style={shared.sessionSheetRowSub}>{sub}</Text> : null}
        {children}
      </View>
    </View>
  )
}
