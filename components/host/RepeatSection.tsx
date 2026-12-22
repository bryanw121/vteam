import React from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Text } from '../ui/Text'
import { Chip } from '../ui/Chip'
import { DatePickerField } from '../DatePickerField'
import { DAY_LABELS_SHORT, shared, theme } from '../../constants'
import { MAX_SERIES_GAMES } from '../../constants/events'
import type { RecurrenceCadence } from '../../constants'
import type { HostRepeatSectionProps } from '../../types'

const CADENCE_OPTIONS: { value: RecurrenceCadence; label: string }[] = [
  { value: 'weekly',   label: 'Every week' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly',  label: 'Every month' },
]

/** Repeat (create only): cadence, weekdays, until, and how many games it makes. */
export function RepeatSection({ recurrence, onChange, eventCount, errors, field }: HostRepeatSectionProps) {
  const showDayPicker = recurrence.enabled && recurrence.cadence !== 'monthly'
  const toggleDay = (dayIdx: number) => onChange(prev => {
    const already = prev.days.includes(dayIdx)
    return { ...prev, days: already ? prev.days.filter(d => d !== dayIdx) : [...prev.days, dayIdx] }
  })
  return (
    <View style={shared.formField} ref={field?.('repeat')}>
      <Text style={shared.formFieldLabel} testID="form-field-label">Repeat</Text>
      <View style={[shared.chipRowWrap, { marginTop: 8 }]}>
        <Chip role="radio" label="Once" active={!recurrence.enabled} onPress={() => onChange(prev => ({ ...prev, enabled: false }))} testID="host-repeat-once" />
        {CADENCE_OPTIONS.map(opt => (
          <Chip
            key={opt.value}
            role="radio"
            label={opt.label}
            active={recurrence.enabled && recurrence.cadence === opt.value}
            onPress={() => onChange(prev => ({ ...prev, enabled: true, cadence: opt.value }))}
            testID={`host-repeat-${opt.value}`}
          />
        ))}
      </View>
      {recurrence.enabled && (
        <View style={{ marginTop: 14, gap: 12 }}>
          {showDayPicker && (
            <View>
              <Text style={[shared.caption, { marginBottom: theme.spacing.xs }]}>On these days</Text>
              <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                {DAY_LABELS_SHORT.map((label, i) => {
                  const active = recurrence.days.includes(i)
                  return (
                    <TouchableOpacity
                      key={i}
                      onPress={() => toggleDay(i)}
                      style={{
                        width: 36, height: 36, borderRadius: 18,
                        borderWidth: 1.5,
                        borderColor: active ? theme.colors.primary : theme.colors.border,
                        backgroundColor: active ? theme.colors.primary : 'transparent',
                        alignItems: 'center', justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: theme.font.size.xs, fontWeight: theme.font.weight.semibold, color: active ? theme.colors.white : theme.colors.subtext }}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>
            </View>
          )}
          <View>
            <Text style={[shared.caption, { marginBottom: theme.spacing.xs }]}>Until</Text>
            <DatePickerField value={recurrence.endDate} onChange={d => onChange(prev => ({ ...prev, endDate: d }))} label={null} dayOnly />
          </View>
          {errors?.repeat ? <Text style={shared.errorText} testID="host-repeat-error">{errors.repeat}</Text> : null}
          {eventCount > 0 && eventCount <= MAX_SERIES_GAMES && (
            <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.primaryText }}>
              Posts {eventCount} game{eventCount !== 1 ? 's' : ''}
            </Text>
          )}
        </View>
      )}
    </View>
  )
}
