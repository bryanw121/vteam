import React, { useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput } from '../ui/Text'
import { FormField } from '../ui/FormField'
import { DatePickerField } from '../DatePickerField'
import { LocationPickerField } from '../LocationPickerField'
import { BottomSheet } from '../ui/BottomSheet'
import { DURATION_OPTIONS, shared, theme } from '../../constants'
import type { HostBasicsSectionProps } from '../../types'
import { cityDate } from '../../utils/cityTime'
import { formStart } from '../../utils/hostForm'

/** Title, location, date & time, duration. */
export function BasicsSection({ form, setField, userId, recentVenues, onChangeDate, titlePlaceholder, errors, field }: HostBasicsSectionProps) {
  const [durationModalOpen, setDurationModalOpen] = useState(false)
  return (
    <>
      {/* ── Title ── */}
      <View ref={field?.('title')}>
      <FormField label="Title" error={errors?.title} errorTestID="host-title-error">
        <TextInput
          testID="host-title-input"
          value={form.title}
          onChangeText={v => setField('title', v)}
          placeholder={titlePlaceholder ?? 'Friday Night Round Robin'}
          placeholderTextColor={theme.colors.subtext}
          style={shared.formFieldInput}
        />
      </FormField>
      </View>

      {/* ── Location ── */}
      <View ref={field?.('location')}>
      <FormField label="Location" error={errors?.location} errorTestID="host-location-error">
        <LocationPickerField
          value={form.location ? { display: form.location, latitude: form.locationLatitude, longitude: form.locationLongitude } : null}
          onChange={loc => {
            setField('location', loc.display)
            setField('locationLatitude', loc.latitude)
            setField('locationLongitude', loc.longitude)
          }}
          userId={userId}
          recentVenues={recentVenues}
        />
      </FormField>
      </View>

      {/* ── Date + Time (DatePickerField handles both) ── */}
      <View ref={field?.('date')}>
      <FormField label="Date & time" error={errors?.date} errorTestID="host-date-error">
        <DatePickerField value={form.date} onChange={onChangeDate} label={null} />
        {/* Every date in the app says its day (the picker's own field can't): "Sat, Dec 5". */}
        {form.date && <Text style={shared.caption} testID="host-date-weekday">{cityDate(formStart(form))}</Text>}
      </FormField>
      </View>

      {/* ── Duration ── */}
      <FormField label="Duration">
        <TouchableOpacity
          onPress={() => setDurationModalOpen(true)}
          activeOpacity={0.7}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}
        >
          <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.lgs, color: theme.colors.text, fontWeight: '500' }}>
            {DURATION_OPTIONS.find(o => o.minutes === form.durationMinutes)?.label ?? 'Select'}
          </Text>
          <Ionicons name="chevron-down" size={16} color={theme.colors.subtext} />
        </TouchableOpacity>
        {/* A list of choices: a bottom sheet, like every other picker (#389). */}
        <BottomSheet visible={durationModalOpen} onDismiss={() => setDurationModalOpen(false)} title="Duration" maxWidth={560}>
          <View accessibilityRole="radiogroup">
            {DURATION_OPTIONS.map((opt, i) => {
              const active = form.durationMinutes === opt.minutes
              return (
                <TouchableOpacity
                  key={opt.minutes}
                  testID={`duration-option-${opt.minutes}`}
                  onPress={() => { setField('durationMinutes', opt.minutes); setDurationModalOpen(false) }}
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
    </>
  )
}
