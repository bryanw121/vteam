import { TouchableOpacity, View } from 'react-native'
import { Text } from './ui/Text'
import DateTimePicker from '@react-native-community/datetimepicker'
import { DatePickerFieldClear } from './DatePickerFieldClear'
import { shared, theme } from '../constants'
import { colorScheme } from '../constants/theme'
import { DATE_FIELD_COPY } from '../constants/formErrors'
import { earliestPick, nextFullHour } from '../utils/datePicker'
import type { DatePickerFieldProps } from '../types/datePicker'

/**
 * iPhone (Android and web have their own files): the system's compact date and time pills.
 * iOS draws the compact picker's pill as a see-through system fill over our card, so its text must
 * follow the app's scheme: a fixed `light` put black time text on the dark card (Dec 5 2026).
 * The pill can't show "not set" (it showed today), so an unset date is a button that sets one.
 */
export function DatePickerField({ value, onChange, onClear, placeholder, label, dayOnly }: DatePickerFieldProps) {
  return (
    <View style={shared.inputContainer}>
      {label !== null && <Text style={shared.label}>{label ?? 'Date & time'}</Text>}
      <View style={shared.pickerBox}>
        {value ? (
          <>
            <View style={shared.pickerItem}>
              <Text style={shared.pickerLabel}>{DATE_FIELD_COPY.date}</Text>
              <DateTimePicker
                value={value}
                mode="date"
                display="compact"
                minimumDate={earliestPick(value)}
                themeVariant={colorScheme}
                accentColor={theme.colors.primaryText}
                onChange={(_, d) => { if (d) onChange(d) }}
              />
            </View>
            {!dayOnly && (
              <>
                <View style={shared.pickerDivider} />
                <View style={shared.pickerItem}>
                  <Text style={shared.pickerLabel}>{DATE_FIELD_COPY.time}</Text>
                  <DateTimePicker
                    value={value}
                    mode="time"
                    display="compact"
                    minuteInterval={5}
                    themeVariant={colorScheme}
                    accentColor={theme.colors.primaryText}
                    onChange={(_, d) => { if (d) onChange(d) }}
                  />
                </View>
              </>
            )}
          </>
        ) : (
          <TouchableOpacity onPress={() => onChange(nextFullHour())} accessibilityRole="button" style={shared.pickerButton} testID="date-picker-set">
            <Text style={shared.pickerLabel}>{DATE_FIELD_COPY.date}</Text>
            <Text style={shared.pickerPlaceholder}>{placeholder ?? DATE_FIELD_COPY.pickDate}</Text>
          </TouchableOpacity>
        )}
      </View>
      {value && onClear && <DatePickerFieldClear onClear={onClear} />}
    </View>
  )
}
