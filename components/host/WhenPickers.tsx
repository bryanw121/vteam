import React, { useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import DateTimePicker from '@react-native-community/datetimepicker'
import { BottomSheet } from '../ui/BottomSheet'
import { theme } from '../../constants'
import { colorScheme } from '../../constants/theme'
import type { WhenPickerProps } from '../../types'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { earliestPick } from '../../utils/datePicker'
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
