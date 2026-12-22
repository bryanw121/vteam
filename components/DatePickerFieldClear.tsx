import React from 'react'
import { TouchableOpacity } from 'react-native'
import { Text } from './ui/Text'
import { shared } from '../constants'
import { DATE_FIELD_COPY } from '../constants/formErrors'
import { hitV } from '../utils/hitArea'
import type { DatePickerFieldClearProps } from '../types/datePicker'

/** "Clear" under an optional date that is set (DatePickerField on every platform). */
export function DatePickerFieldClear({ onClear }: DatePickerFieldClearProps) {
  return (
    <TouchableOpacity onPress={onClear} accessibilityRole="button" accessibilityLabel={DATE_FIELD_COPY.clearLabel} style={[hitV(20), { alignSelf: 'flex-start' }]} testID="date-picker-clear">
      <Text style={shared.emptyStateAction}>{DATE_FIELD_COPY.clear}</Text>
    </TouchableOpacity>
  )
}
