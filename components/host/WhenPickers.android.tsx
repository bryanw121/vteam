import React from 'react'
import { TouchableOpacity } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { Text } from '../ui/Text'
import { theme } from '../../constants'
import type { WhenFieldProps, WhenPickerProps } from '../../types'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { earliestPick, nextFullHour } from '../../utils/datePicker'
import { pickedTimeLabel, withDayAndTime } from '../../utils/datePickerAndroid'
import { fieldDayLabel, fieldTimeLabel } from '../../utils/whenFields'
import { hostStyles as styles } from './hostStyles'

/** Android's date and time are dialogs: each opens only when tapped, and dismissing one changes nothing. */
export function DayPicker({ value, onChange }: WhenPickerProps) {
  const open = () => DateTimePickerAndroid.open({
    value, mode: 'date', minimumDate: earliestPick(value),
    onValueChange: (_, day) => onChange(withDayAndTime(day, value)),
    onDismiss: () => {},
  })
  return (
    <TouchableOpacity testID="host-day-other" onPress={open} accessibilityRole="button" accessibilityLabel={HOST_FORM_COPY.otherDay} style={styles.day}>
      <Ionicons name="calendar-outline" size={22} color={theme.colors.primaryText} />
    </TouchableOpacity>
  )
}

export function TimePicker({ value, onChange }: WhenPickerProps) {
  const open = () => DateTimePickerAndroid.open({
    value, mode: 'time', is24Hour: false, minuteInterval: 5,
    onValueChange: (_, time) => onChange(withDayAndTime(value, time)),
    onDismiss: () => {},
  })
  return (
    <TouchableOpacity testID="host-time" onPress={open} accessibilityRole="button" accessibilityLabel={`${HOST_FORM_COPY.time}: ${pickedTimeLabel(value)}`} style={styles.box}>
      <Text style={styles.boxText}>{pickedTimeLabel(value)}</Text>
      <Ionicons name="chevron-down" size={16} color={theme.colors.subtext} />
    </TouchableOpacity>
  )
}

/** What is picked, or what to pick: the box that opens a dialog. */
function Box({ words, set, onPress, testID }: { words: string; set: boolean; onPress: () => void; testID: string }) {
  return (
    <TouchableOpacity testID={testID} onPress={onPress} accessibilityRole="button" style={styles.box}>
      <Text style={[styles.boxText, !set && styles.unset]}>{words}</Text>
      <Ionicons name="chevron-down" size={16} color={theme.colors.subtext} />
    </TouchableOpacity>
  )
}

/** A day that may not be picked yet (a tournament's). */
export function DayField({ value, onChange, placeholder, testID }: WhenFieldProps) {
  const open = () => DateTimePickerAndroid.open({
    value: value ?? nextFullHour(), mode: 'date', minimumDate: earliestPick(value),
    onValueChange: (_, day) => onChange(day),
    onDismiss: () => {},
  })
  return <Box words={value ? fieldDayLabel(value) : placeholder} set={!!value} onPress={open} testID={testID} />
}

/** A time that may not be picked yet; dismissing the dialog leaves it so. */
export function TimeField({ value, onChange, placeholder, testID }: WhenFieldProps) {
  const from = value ?? new Date(2000, 0, 1, 9, 0)
  const open = () => DateTimePickerAndroid.open({
    value: from, mode: 'time', is24Hour: false, minuteInterval: 5,
    onValueChange: (_, time) => onChange(withDayAndTime(from, time)),
    onDismiss: () => {},
  })
  return <Box words={value ? fieldTimeLabel(value) : placeholder} set={!!value} onPress={open} testID={testID} />
}
