import React, { useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import DateTimePicker from '@react-native-community/datetimepicker'
import { BottomSheet } from '../ui/BottomSheet'
import { theme } from '../../constants'
import { colorScheme } from '../../constants/theme'
import { Button } from '../Button'
import { Text } from '../ui/Text'
import type { WhenFieldProps, WhenPickerProps } from '../../types'
import { fieldDayLabel, fieldTimeLabel } from '../../utils/whenFields'
import { earliestPick, nextFullHour } from '../../utils/datePicker'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { hostStyles as styles } from './hostStyles'

/** iPhone (Android and web have their own files): the system calendar in a sheet, closed by picking a day. */
export function DayPicker({ value, onChange }: WhenPickerProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <TouchableOpacity testID="host-day-other" onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={HOST_FORM_COPY.otherDay} style={styles.day}>
        <Ionicons name="calendar-outline" size={22} color={theme.colors.primaryText} />
      </TouchableOpacity>
      <BottomSheet visible={open} onDismiss={() => setOpen(false)} title={HOST_FORM_COPY.otherDay}>
        <DateTimePicker
          value={value}
          mode="date"
          display="inline"
          minimumDate={earliestPick(value)}
          themeVariant={colorScheme}
          accentColor={theme.colors.primaryText}
          onChange={(_, d) => { if (d) { onChange(d); setOpen(false) } }}
        />
      </BottomSheet>
    </>
  )
}

/** The start time, in the system's own time pill. */
export function TimePicker({ value, onChange }: WhenPickerProps) {
  return (
    <View style={[styles.box, { paddingHorizontal: 6 }]} testID="host-time">
      <DateTimePicker
        value={value}
        mode="time"
        display="compact"
        minuteInterval={5}
        themeVariant={colorScheme}
        accentColor={theme.colors.primaryText}
        accessibilityLabel={HOST_FORM_COPY.time}
        onChange={(_, d) => { if (d) onChange(d) }}
      />
    </View>
  )
}

/** What is picked, or what to pick: the box that opens a picker. */
function Box({ words, set, onPress, testID }: { words: string; set: boolean; onPress: () => void; testID: string }) {
  return (
    <TouchableOpacity testID={testID} onPress={onPress} accessibilityRole="button" style={styles.box}>
      <Text style={[styles.boxText, !set && styles.unset]}>{words}</Text>
      <Ionicons name="chevron-down" size={16} color={theme.colors.subtext} />
    </TouchableOpacity>
  )
}

/** A day that may not be picked yet (a tournament's): the calendar in a sheet. */
export function DayField({ value, onChange, placeholder, testID }: WhenFieldProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Box words={value ? fieldDayLabel(value) : placeholder} set={!!value} onPress={() => setOpen(true)} testID={testID} />
      <BottomSheet visible={open} onDismiss={() => setOpen(false)} title={placeholder}>
        <DateTimePicker
          value={value ?? nextFullHour()}
          mode="date"
          display="inline"
          minimumDate={earliestPick(value)}
          themeVariant={colorScheme}
          accentColor={theme.colors.primaryText}
          onChange={(_, d) => { if (d) { onChange(d); setOpen(false) } }}
        />
      </BottomSheet>
    </>
  )
}

/** A time that may not be picked yet: the wheel in a sheet, kept with Done (the wheel alone can't say "not picked"). */
export function TimeField({ value, onChange, placeholder, testID }: WhenFieldProps) {
  const [turning, setTurning] = useState<Date | null>(null)
  return (
    <>
      <Box words={value ? fieldTimeLabel(value) : placeholder} set={!!value} onPress={() => setTurning(value ?? new Date(2000, 0, 1, 9, 0))} testID={testID} />
      <BottomSheet visible={!!turning} onDismiss={() => setTurning(null)} title={placeholder}>
        <DateTimePicker
          value={turning ?? new Date(2000, 0, 1, 9, 0)}
          mode="time"
          display="spinner"
          minuteInterval={5}
          themeVariant={colorScheme}
          onChange={(_, d) => { if (d) setTurning(d) }}
        />
        <Button label="Done" onPress={() => { if (turning) onChange(turning); setTurning(null) }} testID={`${testID}-done`} />
      </BottomSheet>
    </>
  )
}
