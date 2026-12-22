import React from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { FormField } from '../ui/FormField'
import { LocationPickerField } from '../LocationPickerField'
import { theme } from '../../constants'
import type { HostWhereSectionProps } from '../../types'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { hostStyles as styles } from './hostStyles'

const SHOWN = 3
/** A saved place can carry its whole address: the chip says its name. */
const shortName = (display: string) => display.split(',')[0].trim() || display

/** Where: the host's last places as chips (the picked one first when it isn't among them), and Search. */
export function WhereSection({ form, userId, recentVenues, onPick, errors, field }: HostWhereSectionProps) {
  const recent = recentVenues.slice(0, SHOWN)
  const picked = form.location.trim()
  const chips = picked && !recent.some(v => v.display === form.location)
    ? [{ display: form.location, latitude: form.locationLatitude, longitude: form.locationLongitude, surface: null }, ...recent.slice(0, SHOWN - 1)]
    : recent
  return (
    <View ref={field?.('location')}>
      <FormField label={HOST_FORM_COPY.where} error={errors?.location} errorTestID="host-location-error">
        <View style={[styles.row, { marginTop: 6 }]}>
          {chips.map((v, i) => {
            const on = v.display === form.location
            return (
              <TouchableOpacity
                key={v.display}
                testID={`host-place-${i}`}
                onPress={() => onPick(on ? { display: '', latitude: null, longitude: null } : v)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                aria-pressed={on}
                accessibilityLabel={v.display}
                style={[styles.pill, on && styles.on]}
              >
                <Text style={[styles.pillText, on && styles.onText]}>{shortName(v.display)}</Text>
              </TouchableOpacity>
            )
          })}
          <LocationPickerField
            value={picked ? { display: form.location, latitude: form.locationLatitude, longitude: form.locationLongitude } : null}
            onChange={onPick}
            userId={userId}
            recentVenues={recentVenues}
            trigger={open => (
              <TouchableOpacity testID="location-picker-trigger" onPress={open} accessibilityRole="button" aria-haspopup="dialog" style={styles.pill}>
                <Ionicons name="search" size={16} color={theme.colors.primaryText} />
                <Text style={[styles.pillText, styles.pillAction]}>{HOST_FORM_COPY.search}</Text>
              </TouchableOpacity>
            )}
          />
        </View>
      </FormField>
    </View>
  )
}
