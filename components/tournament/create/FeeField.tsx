import React from 'react'
import { View } from 'react-native'
import { Text, TextInput } from '../../ui/Text'
import { FormField } from '../../ui/FormField'
import { shared, theme } from '../../../constants'
import { TOURNAMENT_FORM_WORDS as W } from '../../../constants/tournamentFormErrors'
import { normalizePriceText, parsePrice, sanitizePriceInput } from '../../../utils'
import type { TournamentFeeFieldProps } from '../../../types'
import { TextBox } from './CreateBits'

const mark = { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.subtext }

/** Entry fee, per team or (solo sign-up) per player, and a Venmo handle once there is one. Empty is free. */
export function FeeField({ draft, update, error, field }: TournamentFeeFieldProps) {
  return (
    <View ref={field}>
      <FormField label={W.fee} error={error} errorTestID="tournament-price-error">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, flexWrap: 'wrap' }}>
          <Text style={mark}>$</Text>
          <TextBox
            // The text as typed, never a number per keystroke: "5." read back as "5", so 5.50 became $550.
            value={draft.priceText}
            onChangeText={v => update({ priceText: sanitizePriceInput(v) })}
            onBlur={() => update({ priceText: normalizePriceText(draft.priceText) })}
            placeholder="Free"
            keyboardType="decimal-pad"
            testID="tournament-price-input"
            // Large text: "per team" goes under the amount instead of off the side.
            style={{ flexGrow: 1, flexShrink: 1, flexBasis: 80, minWidth: 80 }}
          />
          <Text style={shared.caption}>{draft.teamMode === 'solo' ? 'per player' : 'per team'}</Text>
        </View>
        {parsePrice(draft.priceText) !== null && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderTopWidth: 1, borderTopColor: theme.colors.border, marginTop: theme.spacing.sm, paddingTop: theme.spacing.xs }}>
            <Text style={mark}>@</Text>
            <TextInput
              value={draft.venmoHandle}
              onChangeText={v => update({ venmoHandle: v.replace(/^@/, '') })}
              placeholder="Venmo handle (optional)"
              placeholderTextColor={theme.colors.subtext}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Venmo handle"
              style={[shared.formFieldInput, { flex: 1 }]}
            />
          </View>
        )}
      </FormField>
    </View>
  )
}
