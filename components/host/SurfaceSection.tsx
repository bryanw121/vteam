import React from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Text } from '../ui/Text'
import { FormField } from '../ui/FormField'
import { SURFACE_ACCENTS, SURFACE_OPTIONS } from '../../constants'
import type { HostDetailsSectionProps } from '../../types'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { hostStyles as styles } from './hostStyles'

/** Surface, up front (Dec 22 2026): it colours the card and drives the feed's filter. Tap the picked one to clear it. */
export function SurfaceSection({ form, setField }: Pick<HostDetailsSectionProps, 'form' | 'setField'>) {
  return (
    <FormField label={HOST_FORM_COPY.surface}>
      <View style={styles.surfaces}>
        {SURFACE_OPTIONS.map(opt => {
          const on = form.surface === opt.id
          return (
            <TouchableOpacity
              key={opt.id}
              testID={`event-surface-${opt.id}`}
              onPress={() => setField('surface', on ? null : opt.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              aria-pressed={on}
              style={[styles.surface, on && styles.surfaceOn]}
            >
              <View style={[styles.dot, { backgroundColor: SURFACE_ACCENTS[opt.id] }]} />
              <Text style={styles.pillText}>{opt.label}</Text>
            </TouchableOpacity>
          )
        })}
      </View>
    </FormField>
  )
}
