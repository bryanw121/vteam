import { TouchableOpacity, View } from 'react-native'
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { Text } from './ui/Text'
import { DatePickerFieldClear } from './DatePickerFieldClear'
import { shared } from '../constants'
import { DATE_FIELD_COPY } from '../constants/formCopy'
import { earliestPick, nextFullHour } from '../utils/datePicker'
import { pickedDayLabel, pickedTimeLabel, withDayAndTime } from '../utils/datePickerAndroid'
import type { DatePickerFieldProps } from '../types/datePicker'

/**
 * Android's date and time are dialogs, not controls: the library's component draws nothing
 * and opens one each time it renders with a new `onChange` (Dec 21 2026: New game opened two on
 * arrival and two more on every letter typed). So: a button each for the date and the time, showing
 * what is chosen, that opens its dialog when tapped. Dismissing a dialog changes nothing.
 */
export function DatePickerField({ value, onChange, onClear, placeholder, label, dayOnly }: DatePickerFieldProps) {
  const from = value ?? nextFullHour()

  function pickDay() {
    DateTimePickerAndroid.open({
      value: from,
      mode: 'date',
      minimumDate: earliestPick(value),
      onValueChange: (_, day) => onChange(withDayAndTime(day, from)),
      onDismiss: () => {},
    })
  }
  function pickTime() {
    DateTimePickerAndroid.open({
      value: from,
      mode: 'time',
      is24Hour: false,
      minuteInterval: 5,
      onValueChange: (_, time) => onChange(withDayAndTime(from, time)),
      onDismiss: () => {},
    })
  }

  const day = value ? pickedDayLabel(value) : placeholder ?? DATE_FIELD_COPY.pickDate
  return (
    <View style={shared.inputContainer}>
      {label !== null && <Text style={shared.label}>{label ?? 'Date & time'}</Text>}
      <View style={shared.pickerBox}>
        <TouchableOpacity onPress={pickDay} accessibilityRole="button" accessibilityLabel={`${DATE_FIELD_COPY.date}: ${day}`} style={shared.pickerButton} testID="date-picker-date">
          <Text style={shared.pickerLabel}>{DATE_FIELD_COPY.date}</Text>
          <Text style={value ? shared.pickerValue : shared.pickerPlaceholder}>{day}</Text>
        </TouchableOpacity>
        {value && !dayOnly && (
          <>
            <View style={shared.pickerDivider} />
            <TouchableOpacity onPress={pickTime} accessibilityRole="button" accessibilityLabel={`${DATE_FIELD_COPY.time}: ${pickedTimeLabel(value)}`} style={shared.pickerButton} testID="date-picker-time">
              <Text style={shared.pickerLabel}>{DATE_FIELD_COPY.time}</Text>
              <Text style={shared.pickerValue}>{pickedTimeLabel(value)}</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
      {value && onClear && <DatePickerFieldClear onClear={onClear} />}
    </View>
  )
}
