import { View } from 'react-native'
import { Text } from './ui/Text'
import DateTimePicker from '@react-native-community/datetimepicker'
import { shared, theme } from '../constants'
import { colorScheme } from '../constants/theme'

type Props = {
  value: Date | null
  onChange: (date: Date) => void
  placeholder?: string
  /** The field's label; null when the form already labels the section (the host form, #526). */
  label?: string | null
}

/**
 * iOS draws the compact picker's pill as a see-through system fill over our card, so its text must
 * follow the app's scheme: a fixed `light` put black time text on the dark card (Dec 5 2026).
 */
export function DatePickerField({ value, onChange, label }: Props) {
  const effective = value ?? new Date()
  return (
    <View style={shared.inputContainer}>
      {label !== null && <Text style={shared.label}>{label ?? 'Date & time'}</Text>}
      <View style={shared.pickerBox}>
        <View style={shared.pickerItem}>
          <Text style={shared.pickerLabel}>Date</Text>
          <DateTimePicker
            value={effective}
            mode="date"
            display="compact"
            minimumDate={new Date()}
            themeVariant={colorScheme}
            accentColor={theme.colors.primaryText}
            onChange={(_, d) => { if (d) onChange(d) }}
          />
        </View>
        <View style={shared.pickerDivider} />
        <View style={shared.pickerItem}>
          <Text style={shared.pickerLabel}>Time</Text>
          <DateTimePicker
            value={effective}
            mode="time"
            display="compact"
            minuteInterval={5}
            themeVariant={colorScheme}
            accentColor={theme.colors.primaryText}
            onChange={(_, d) => { if (d) onChange(d) }}
          />
        </View>
      </View>
    </View>
  )
}
