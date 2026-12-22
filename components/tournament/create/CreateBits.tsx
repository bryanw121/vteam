import React from 'react'
import { View, TouchableOpacity } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput, useScaledFontSize, useWrappingRow } from '../../ui/Text'
import { shared, theme, TIGHT_TEXT_SCALE } from '../../../constants'
import { FormField } from '../../ui/FormField'
import { hitSquare } from '../../../utils/hitArea'
import { TOURNAMENT_STEP_LABELS } from '../../../utils/tournamentDraft'
import type {
  WizardFieldProps, WizardPreviewRowProps, WizardSectionLabelProps, WizardStepIndicatorProps, WizardStepperProps, WizardStepperRowProps,
  WizardTextBoxProps, WizardToggleProps,
} from '../../../types'

/** The tournament wizard's small form pieces (#325): steps, labels, fields, steppers, toggles. */

export function StepIndicator({ current }: WizardStepIndicatorProps) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, gap: 0 }}>
      {TOURNAMENT_STEP_LABELS.map((label, i) => {
        const done    = i < current
        const active  = i === current
        return (
          <React.Fragment key={i}>
            {i > 0 && (
              // The lines give way first, so the five steps fit a 320-px phone at any text size (#605).
              <View style={{ height: 1, width: 24, minWidth: 4, flexShrink: 1, backgroundColor: done ? theme.colors.primary : theme.colors.border }} />
            )}
            <View style={{ alignItems: 'center', gap: 4 }}>
              <View style={{
                width: 28, height: 28, borderRadius: 14,
                backgroundColor: active ? theme.colors.primary : done ? theme.colors.primarySoft : theme.colors.card,
                borderWidth: active || done ? 0 : 1,
                borderColor: theme.colors.border,
                alignItems: 'center', justifyContent: 'center',
              }}>
                {done
                  ? <Ionicons name="checkmark" size={14} color={theme.colors.primaryText} />
                  : <Text maxFontSizeMultiplier={TIGHT_TEXT_SCALE} style={{ fontFamily: theme.fonts.displaySemiBold, fontSize: theme.font.size.xs, color: active ? theme.colors.onPrimary : theme.colors.subtext }}>{i + 1}</Text>
                }
              </View>
              <Text maxFontSizeMultiplier={TIGHT_TEXT_SCALE} style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, color: active ? theme.colors.primaryText : theme.colors.subtext, letterSpacing: 0.3 }}>
                {label}
              </Text>
            </View>
          </React.Fragment>
        )
      })}
    </View>
  )
}

/**
 * A heading over a group of choices (formats, team modes, scoring phases): the FormField label's
 * look (#708), so every label in the wizard reads like the host form's.
 */
export function SectionLabel({ label }: WizardSectionLabelProps) {
  return <Text style={[shared.formFieldLabel, { marginTop: 6, marginBottom: 8, marginLeft: 4 }]} testID="form-field-label">{label}</Text>
}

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

export function NumericStepper({ value, onChange, min = 0, max = 99, label }: WizardStepperProps) {
  const button = (icon: 'remove' | 'add', next: number) => (
    <TouchableOpacity
      onPress={() => onChange(next)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${icon === 'add' ? 'one more' : 'one less'}`}
      style={hitSquare(38)}
    >
      <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={16} color={theme.colors.text} />
      </View>
    </TouchableOpacity>
  )
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 0 }}>
      {button('remove', Math.max(min, value - 1))}
      <Text style={{ fontFamily: theme.fonts.displaySemiBold, fontSize: theme.font.size.lg, color: theme.colors.text, minWidth: 40, textAlign: 'center' }}>{value}</Text>
      {button('add', Math.min(max, value + 1))}
    </View>
  )
}

/** A number to set: its words, then the stepper, which drops under the words when big text leaves no room (#605). */
export function StepperRow({ label, sub, before, style, ...stepper }: WizardStepperRowProps) {
  const wraps = useWrappingRow(110)
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: theme.spacing.sm, rowGap: theme.spacing.sm }, wraps.row, style]}>
      <View style={wraps.words}>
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

export function PreviewRow({ icon, label, value }: WizardPreviewRowProps) {
  // The value drops under its label when big text leaves no room beside it (#605).
  const wraps = useWrappingRow(90)
  // The label column grows with the text, so "Registration" stays whole and the values line up.
  const labelWidth = useScaledFontSize(110)
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.border }, wraps.row]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: '100%' }}>
        <Ionicons name={icon} size={16} color={theme.colors.subtext} />
        <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.smd, color: theme.colors.subtext, width: labelWidth, flexShrink: 1 }}>{label}</Text>
      </View>
      <Text style={[{ fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.smd, color: theme.colors.text }, wraps.words]}>{value}</Text>
    </View>
  )
}
