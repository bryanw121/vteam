import React from 'react'
import { TouchableOpacity } from 'react-native'
import { Text } from './ui/Text'
import { shared } from '../constants'
import { DATE_FIELD_COPY } from '../constants/formCopy'
import { TAP_MIN } from '../utils/hitArea'
import type { DatePickerFieldClearProps } from '../types/datePicker'

/** "Clear" under an optional date that is set (DatePickerField on every platform). */
export function DatePickerFieldClear({ onClear }: DatePickerFieldClearProps) {
  return (
    <TouchableOpacity onPress={onClear} accessibilityRole="button" accessibilityLabel={DATE_FIELD_COPY.clearLabel} style={{ alignSelf: 'flex-start', minHeight: TAP_MIN, minWidth: TAP_MIN, justifyContent: 'center' }} testID="date-picker-clear">
      <Text style={shared.emptyStateAction}>{DATE_FIELD_COPY.clear}</Text>
    </TouchableOpacity>
  )
}
