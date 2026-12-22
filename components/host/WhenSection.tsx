import React, { useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, useScaledFontSize } from '../ui/Text'
import { FormField } from '../ui/FormField'
import { BottomSheet } from '../ui/BottomSheet'
import { DURATION_OPTIONS, TIGHT_TEXT_SCALE, shared, theme } from '../../constants'
import type { HostWhenSectionProps } from '../../types'
import { formatDate } from '../../utils/dateFormat'
import { cityDate } from '../../utils/cityTime'
import { dayChoices, formStart, onDay, sameDay } from '../../utils/hostForm'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { DayPicker, TimePicker } from './WhenPickers'
import { hostStyles as styles } from './hostStyles'

/** When: the next days as chips and a calendar for the rest, the start time, and how long it lasts. */
export function WhenSection({ form, setField, onChangeDate, errors, field }: HostWhenSectionProps) {
  const [picking, setPicking] = useState(false)
  const days = dayChoices(form.date)
  const room = { flexBasis: useScaledFontSize(34, TIGHT_TEXT_SCALE) }
  // Past the five days the chip's number alone doesn't say which month.
  const far = !days.slice(0, -1).some(d => sameDay(d, form.date)) || days[0] > days[1]
  return (
    <View ref={field?.('date')}>
      <FormField label={HOST_FORM_COPY.when} error={errors?.date} errorTestID="host-date-error">
        <View style={styles.days}>
          {days.map((d, i) => {
            const on = sameDay(d, form.date)
            return (
              <TouchableOpacity
                key={i}
                testID={`host-day-${i}`}
                onPress={() => onChangeDate(onDay(d, form.date))}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                aria-pressed={on}
                accessibilityLabel={dayLabel(d, { weekday: 'long', month: 'long', day: 'numeric' })}
                style={[styles.day, room, on && styles.on]}
              >
                <Text maxFontSizeMultiplier={TIGHT_TEXT_SCALE} style={[styles.dayName, on && styles.onText]}>{dayLabel(d, { weekday: 'short' })}</Text>
                <Text maxFontSizeMultiplier={TIGHT_TEXT_SCALE} style={[styles.dayNumber, on && styles.onText]}>{d.getDate()}</Text>
              </TouchableOpacity>
            )
          })}
          <DayPicker value={form.date} onChange={d => onChangeDate(onDay(d, form.date))} />
        </View>
        {far && <Text style={[shared.caption, { marginTop: 6 }]} testID="host-date-weekday">{cityDate(formStart(form))}</Text>}
        <View style={styles.boxes}>
          <TimePicker value={form.date} onChange={onChangeDate} />
          <TouchableOpacity
            testID="host-duration"
            onPress={() => setPicking(true)}
            accessibilityRole="button"
            accessibilityLabel={`${HOST_FORM_COPY.length}: ${durationLabel(form.durationMinutes)}`}
            style={styles.box}
          >
            <Text style={styles.boxText}>{durationLabel(form.durationMinutes)}</Text>
            <Ionicons name="chevron-down" size={16} color={theme.colors.subtext} />
          </TouchableOpacity>
        </View>
        <BottomSheet visible={picking} onDismiss={() => setPicking(false)} title={HOST_FORM_COPY.length} maxWidth={420}>
          <View accessibilityRole="radiogroup">
            {DURATION_OPTIONS.map((opt, i) => {
              const active = form.durationMinutes === opt.minutes
              return (
                <TouchableOpacity
                  key={opt.minutes}
                  testID={`duration-option-${opt.minutes}`}
                  onPress={() => { setField('durationMinutes', opt.minutes); setPicking(false) }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  aria-checked={active}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingVertical: theme.spacing.md, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: theme.colors.border }}
                >
                  <Text style={{ fontSize: theme.font.size.md, color: active ? theme.colors.primaryText : theme.colors.text, fontWeight: active ? theme.font.weight.semibold : theme.font.weight.regular }}>
                    {opt.label}
                  </Text>
                  {active && <Ionicons name="checkmark" size={16} color={theme.colors.primaryText} />}
                </TouchableOpacity>
              )
            })}
          </View>
        </BottomSheet>
      </FormField>
    </View>
  )
}

const dayLabel = (d: Date, options: Intl.DateTimeFormatOptions) => formatDate(d, options) // wall clock: the form's own value

/** "2 hours"; a length no longer offered (an old game's 75) in minutes. */
const durationLabel = (minutes: number) => DURATION_OPTIONS.find(o => o.minutes === minutes)?.label ?? `${minutes} min`
