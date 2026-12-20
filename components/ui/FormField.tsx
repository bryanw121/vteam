import { View } from 'react-native'
import { Text } from './Text'
import { shared, TIGHT_TEXT_SCALE } from '../../constants'
import type { FormFieldProps, FormHeaderProps } from '../../types'

/**
 * One field of a form (#708): the host form's white card, its uppercase label, the control, and a
 * hint or an error under it. New game, New club, Edit club and the tournament wizard all use it, so a
 * host fills in every form the same way; the UI consistency check's form-label rule keeps it so.
 */
export function FormField({ label, hint, error, labelRight, testID, errorTestID, style, children }: FormFieldProps) {
  return (
    <View style={[shared.formField, style]} testID={testID}>
      {label ? (
        labelRight ? (
          <View style={shared.hostSwitchRow}>
            <Text style={[shared.formFieldLabel, { flexShrink: 1 }]} testID="form-field-label">{label}</Text>
            {labelRight}
          </View>
        ) : (
          <Text style={shared.formFieldLabel} testID="form-field-label">{label}</Text>
        )
      ) : null}
      {children}
      {error ? <Text style={shared.errorText} testID={errorTestID}>{error}</Text> : hint ? <Text style={shared.formFieldHint}>{hint}</Text> : null}
    </View>
  )
}

/** A form's own title in the host form's style ("New game.", "New club.") and the line under it. */
export function FormHeader({ title, subtitle, testID }: FormHeaderProps) {
  return (
    <View style={shared.formHeader}>
      <Text style={shared.formTitle} accessibilityRole="header" maxFontSizeMultiplier={TIGHT_TEXT_SCALE} testID={testID ?? 'screen-title'}>{title}</Text>
      {subtitle ? <Text style={shared.formSubtitle}>{subtitle}</Text> : null}
    </View>
  )
}
