import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { shared, theme } from '../../constants'
import type { IconButtonProps } from '../../types'
import { Spinner } from './Spinner'
import { hitSquare } from '../../utils/hitArea'

/**
 * Square bordered icon button (the notifications bell). 38pt by default; the tap target is
 * 44 pt whatever the drawn size (#386): the square is a child of a 44-pt touchable.
 */
export function IconButton({ icon, onPress, label, size = 38, active, badge, busy, disabled, testID }: IconButtonProps) {
  return (
    <TouchableOpacity
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active === undefined && !busy && !disabled ? undefined : { selected: active, busy, disabled }}
      style={hitSquare(size)}
    >
      <View style={[shared.iconButton, { width: size, height: size }, disabled && shared.buttonDisabled]}>
      <View>
        {busy
          ? <Spinner size="small" color={theme.colors.text} />
          : (
            <Ionicons
              name={icon}
              size={size === 44 ? 20 : 18}
              color={active ? theme.colors.primaryText : theme.colors.text}
            />
          )}
        {!!badge && <View style={shared.iconButtonDot} testID={testID ? `${testID}-badge` : undefined} />}
      </View>
      </View>
    </TouchableOpacity>
  )
}
