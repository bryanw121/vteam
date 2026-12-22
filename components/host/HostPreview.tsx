import React from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '../ui/Text'
import { shared, theme } from '../../constants'
import { SURFACE_ACCENTS } from '../../constants'
import type { HostPreviewProps } from '../../types'
import { HOST_FORM_COPY } from '../../constants/hostFormErrors'
import { cityDate, cityTime } from '../../utils/cityTime'
import { formStart } from '../../utils/hostForm'

/** The game as players will see it, beside the form on a wide window. */
export function HostPreview({ form, title, price, level }: HostPreviewProps) {
  const start = formStart(form)
  const facts = [
    [HOST_FORM_COPY.players, form.maxAttendees == null ? HOST_FORM_COPY.noLimit : `0 of ${form.maxAttendees}`],
    [HOST_FORM_COPY.price, price],
    ['Level', level],
  ]
  return (
    <View testID="host-preview" style={{ gap: theme.spacing.sm }}>
      <Text style={shared.captionStrong}>{HOST_FORM_COPY.preview}</Text>
      <View style={shared.formField}>
        <View style={[styles.cover, { backgroundColor: form.surface ? SURFACE_ACCENTS[form.surface] : theme.colors.primary }]}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.when}>{`${cityDate(start)} · ${cityTime(start)}`}</Text>
        </View>
        {facts.map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <Text style={shared.caption}>{label}</Text>
            <Text style={styles.value}>{value}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  cover: { minHeight: 170, borderRadius: 20, padding: 18, justifyContent: 'flex-end', gap: 4 },
  title: { fontFamily: theme.fonts.display, fontWeight: '700', fontSize: theme.font.size.xl, color: theme.colors.white },
  when: { fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.md, color: theme.colors.white },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.md, paddingVertical: theme.spacing.sm, paddingHorizontal: 4 },
  value: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text, flexShrink: 1, textAlign: 'right' },
})
