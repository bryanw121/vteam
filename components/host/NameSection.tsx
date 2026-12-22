import React, { useState } from 'react'
import { View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { TextInput } from '../ui/Text'
import { FormField } from '../ui/FormField'
import { shared, theme } from '../../constants'
import type { HostNameSectionProps } from '../../types'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'

/** The name, already written from the surface and the place; typing over it keeps the host's own, clearing it brings it back. */
export function NameSection({ value, auto, onChange, errors, field }: HostNameSectionProps) {
  const [emptied, setEmptied] = useState(false)
  return (
    <View ref={field?.('title')}>
      <FormField label={HOST_FORM_COPY.name} error={errors?.title} errorTestID="host-title-error">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <TextInput
            testID="host-title-input"
            accessibilityLabel={HOST_FORM_COPY.name}
            value={value || (emptied ? '' : auto)}
            onChangeText={v => { setEmptied(v === ''); onChange(v) }}
            onBlur={() => setEmptied(false)}
            placeholder={auto}
            placeholderTextColor={theme.colors.subtext}
            maxLength={100}
            style={[shared.formFieldInput, { flex: 1, minHeight: 32 }]}
          />
          <Ionicons name="pencil" size={16} color={theme.colors.primaryText} />
        </View>
      </FormField>
    </View>
  )
}
