import { TouchableOpacity, View, StyleProp, ViewStyle } from 'react-native'
import { Text } from './ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { shared, theme } from '../constants'
import type { IoniconName } from '../types'
import { Spinner } from './ui/Spinner'
import { hitV } from '../utils/hitArea'

/** A size="sm" button is drawn 36 pt tall; its touchable reaches 44 (#542, hitV). */
const SM_DRAWN = 36

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
type Size = 'sm' | 'md' | 'touch'
type Props = {
  label: string
  onPress: () => void
  loading?: boolean
  variant?: Variant
  disabled?: boolean
  /**
   * 'md' (default) is the existing look; 'sm' is a compact 36pt-tall button;
   * 'touch' has sm's padding but a 44pt minimum height, for toolbars (e.g. the
   * event header) where the touch target matters.
   */
  size?: Size
  /** Leading icon, coloured to match the label. */
  icon?: IoniconName
  style?: StyleProp<ViewStyle>
  accessibilityLabel?: string
  /** Default true (stretch to the parent, as before). False shrinks to content. */
  fullWidth?: boolean
  testID?: string
}

export function Button({
  label, onPress, loading, variant = 'primary', disabled,
  size = 'md', icon, style, accessibilityLabel, fullWidth = true, testID,
}: Props) {
  const buttonStyle = {
    primary: shared.buttonPrimary,
    secondary: shared.buttonSecondary,
    danger: shared.buttonDanger,
    ghost: shared.buttonGhost,
  }[variant]
  const tinted = variant === 'secondary' || variant === 'ghost'
  const labelStyle = tinted ? shared.buttonLabelSecondary : shared.buttonLabelPrimary
  const inactive = !!(disabled || loading)
  // Text on a dark surface: the lighter primaryText passes AA where primary (3.5:1 on card) doesn't (#134).
  const contentColor = tinted ? theme.colors.primaryText : theme.colors.onPrimary
  const iconSize = size === 'sm' ? 14 : 16
  const compact = size === 'sm' || size === 'touch'
  const content = loading
    ? <Spinner color={tinted ? theme.colors.primaryText : theme.colors.white} />
    : (
      <>
        {icon && <Ionicons name={icon} size={iconSize} color={contentColor} />}
        <Text style={[labelStyle, compact && shared.buttonLabelSm]}>{label}</Text>
      </>
    )

  const drawn = [
    shared.buttonBase,
    buttonStyle,
    size === 'sm' && shared.buttonSm,
    size === 'touch' && shared.buttonTouch,
    !!icon && !loading && shared.buttonWithIcon,
    inactive && shared.buttonDisabled,
  ]
  // sm (#542): the pill is drawn 36 pt tall on a child, and the touchable around it reaches
  // 44 pt (hitV: padding given back as negative margin, so the look and layout don't change).
  const hit = size === 'sm'

  return (
    <TouchableOpacity
      style={hit
        ? [hitV(SM_DRAWN), !fullWidth && shared.buttonAuto, style]
        : [...drawn, !fullWidth && shared.buttonAuto, style]}
      onPress={onPress}
      disabled={inactive}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={inactive ? { disabled: true, busy: !!loading } : undefined}
    >
      {hit ? <View style={drawn}>{content}</View> : content}
    </TouchableOpacity>
  )
}
