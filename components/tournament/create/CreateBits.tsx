import React from 'react'
import { View, TouchableOpacity } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput, useWrappingRow } from '../../ui/Text'
import { shared, theme } from '../../../constants'
import { FormField } from '../../ui/FormField'
import { hostStyles as host } from '../../host/hostStyles'
import type {
  WizardFieldProps, WizardPickRowProps, WizardStepperProps, WizardStepperRowProps, WizardTextBoxProps, WizardToggleProps,
} from '../../../types'

/** The tournament wizard's small form pieces (#325): fields, steppers, toggles, choices. */

/** One field: a FormField card (#708), the host form's. */
export function Field({ label, error, errorTestID, children }: WizardFieldProps) {
  return <FormField label={label} error={error} errorTestID={errorTestID}>{children}</FormField>
}

/** A text field inside a Field: the host form's borderless input. */
export function TextBox({ value, onChangeText, placeholder, multiline, keyboardType, style, onBlur, testID }: WizardTextBoxProps) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      onBlur={onBlur}
      testID={testID}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.subtext}
      multiline={multiline}
      keyboardType={keyboardType ?? 'default'}
      inputMode={keyboardType === 'decimal-pad' ? 'decimal' : undefined}
      accessibilityLabel={placeholder}
      style={[shared.formFieldInput, multiline && shared.formFieldInputMultiline, style]}
    />
  )
}

export function NumericStepper({ value, from = 0, onChange, min = 0, max = 99, label }: WizardStepperProps) {
  const button = (icon: 'remove' | 'add', next: number) => (
    <TouchableOpacity
      onPress={() => onChange(next)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${icon === 'add' ? 'one more' : 'one less'}`}
      style={host.step}
    >
      <Ionicons name={icon} size={20} color={theme.colors.primaryText} />
    </TouchableOpacity>
  )
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 0 }}>
      {button('remove', value === null ? from : Math.max(min, value - 1))}
      <Text style={{ fontFamily: theme.fonts.displaySemiBold, fontSize: theme.font.size.lg, color: theme.colors.text, minWidth: 40, textAlign: 'center' }}>{value ?? '–'}</Text>
      {button('add', value === null ? from : Math.min(max, value + 1))}
    </View>
  )
}

/** A number to set: its words, then the stepper, which drops under the words when big text leaves no room (#605). */
export function StepperRow({ label, sub, before, style, ...stepper }: WizardStepperRowProps) {
  const wraps = useWrappingRow(110)
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: theme.spacing.sm, rowGap: theme.spacing.sm }, wraps.row, before ? { flexWrap: 'wrap' } : null, style]}>
      {/* With a control before the stepper, a 320-px phone has no room beside the words: they keep their line. */}
      <View style={[wraps.words, before ? { flexGrow: 1, flexShrink: 0, flexBasis: 'auto', maxWidth: '100%' } : null]}>
        <Text style={{ fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.md, color: theme.colors.text }}>{label}</Text>
        {sub ? <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext, marginTop: 2 }}>{sub}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {before}
        <NumericStepper label={label} {...stepper} />
      </View>
    </View>
  )
}

/** A switch row inside a FormField card (#708). */
export function Toggle({ value, onChange, label, sub }: WizardToggleProps) {
  return (
    <TouchableOpacity
      onPress={() => onChange(!value)}
      activeOpacity={0.8}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      aria-checked={value}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md, minHeight: 44, paddingVertical: 4 }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.md, color: theme.colors.text }}>{label}</Text>
        {sub && <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext, marginTop: 2 }}>{sub}</Text>}
      </View>
      <View style={{
        width: 44, height: 26, borderRadius: 13,
        backgroundColor: value ? theme.colors.primary : theme.colors.border,
        justifyContent: 'center', paddingHorizontal: 3,
      }}>
        <View style={{
          width: 20, height: 20, borderRadius: 10, backgroundColor: theme.colors.white,
          transform: [{ translateX: value ? 18 : 0 }],
        }} />
      </View>
    </TouchableOpacity>
  )
}


/** One choice of a list in a sheet: its picture, what it is, and a tick when it is picked. */
export function PickRow({ icon, label, sub, on, onPress, testID }: WizardPickRowProps) {
  return (
    <TouchableOpacity
      testID={testID}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: 14, paddingVertical: theme.spacing.sm, borderRadius: 16, backgroundColor: on ? theme.colors.primarySoft : theme.colors.background }}
    >
      {icon && <Ionicons name={icon} size={22} color={theme.colors.primaryText} />}
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text }}>{label}</Text>
        {sub ? <Text style={shared.caption}>{sub}</Text> : null}
      </View>
      {on && <Ionicons name="checkmark-circle" size={22} color={theme.colors.primaryText} />}
    </TouchableOpacity>
  )
}
