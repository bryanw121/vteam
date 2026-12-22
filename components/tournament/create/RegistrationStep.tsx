import React from 'react'
import { View, ScrollView, TouchableOpacity } from 'react-native'
import { Text, TextInput, useWrappingRow } from '../../ui/Text'
import { theme, shared } from '../../../constants'
import { Field, NumericStepper, SectionLabel, StepperRow, TextBox } from './CreateBits'
import { FormField } from '../../ui/FormField'
import { hitV } from '../../../utils/hitArea'
import { normalizePriceText, parsePrice, sanitizePriceInput } from '../../../utils'
import type { TournamentStepProps, TournamentTeamMode } from '../../../types'

const TEAM_MODES: { id: TournamentTeamMode; title: string; body: string }[] = [
  { id: 'captains', title: 'Captains build teams', body: 'Captains register a team and invite their own players.' },
  { id: 'solo', title: 'Players sign up solo, I make teams', body: 'You shuffle them when sign-up closes. Pin friends together first.' },
]

/** Wizard step 3: how teams form (#282), team count, roster size, entry fee and Venmo. */
export function RegistrationStep({ draft, heading, update, errors, scroll }: TournamentStepProps) {
  const solo = draft.teamMode === 'solo'
  const wraps = useWrappingRow(110)
  return (
    <ScrollView ref={scroll?.scrollRef} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={shared.scrollContent} showsVerticalScrollIndicator={false}>
      {heading}
      <SectionLabel label="How do teams form?" />
      <View style={{ gap: 10, marginBottom: 16 }} accessibilityRole="radiogroup">
        {TEAM_MODES.map(m => {
          const on = draft.teamMode === m.id
          return (
            <TouchableOpacity
              key={m.id}
              testID={`team-mode-${m.id}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              aria-checked={on}
              onPress={() => update({ teamMode: m.id })}
              style={[shared.card, { marginBottom: 0, flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderWidth: 2, borderColor: on ? theme.colors.primary : theme.colors.border }]}
            >
              <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? theme.colors.primary : theme.colors.border, alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
                {on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primary }} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text }}>{m.title}</Text>
                <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.subtext, marginTop: 2 }}>{m.body}</Text>
              </View>
            </TouchableOpacity>
          )
        })}
      </View>

      {solo && (
        <View ref={scroll?.field('teamSize')}><FormField label="Players per team" error={errors?.teamSize}>
          <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md }, wraps.row]}>
            <Text style={[shared.formFieldHint, { marginTop: 0 }, wraps.words]}>Teams can end up one bigger when sign-ups don't divide evenly</Text>
            <NumericStepper label="Players per team" value={draft.teamSize} onChange={v => update({ teamSize: v })} min={2} max={9} />
          </View>
        </FormField></View>
      )}

      {!solo && <View ref={scroll?.field('roster')}><FormField label="Teams" error={errors?.roster}>
        <StepperRow
          style={{ marginBottom: 16 }}
          label="Max teams"
          sub="Leave empty for unlimited"
          before={
            <TouchableOpacity
              onPress={() => update({ maxTeams: null })}
              accessibilityRole="button"
              accessibilityLabel="No limit on teams"
              accessibilityState={{ selected: draft.maxTeams === null }}
              style={hitV(38)}
            >
              <View style={{ minHeight: 38, minWidth: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: draft.maxTeams === null ? theme.colors.primarySoft : theme.colors.background, borderWidth: 1, borderColor: draft.maxTeams === null ? theme.colors.primary : theme.colors.border }}>
                <Text style={{ fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.xs, color: draft.maxTeams === null ? theme.colors.primaryText : theme.colors.subtext }}>∞</Text>
              </View>
            </TouchableOpacity>
          }
          value={draft.maxTeams ?? 8}
          onChange={v => update({ maxTeams: v })}
          min={2} max={128}
        />

        <View style={{ height: 1, backgroundColor: theme.colors.border, marginBottom: 16 }} />

        <Text style={[shared.formFieldLabel, { marginBottom: 12 }]}>Roster size</Text>
        <StepperRow style={{ marginBottom: 12 }} label="Minimum players" value={draft.minRosterSize} onChange={v => update({ minRosterSize: Math.min(v, draft.maxRosterSize) })} min={1} max={draft.maxRosterSize} />
        <StepperRow label="Maximum players" value={draft.maxRosterSize} onChange={v => update({ maxRosterSize: Math.max(v, draft.minRosterSize) })} min={draft.minRosterSize} max={20} />
      </FormField></View>}

      <View ref={scroll?.field('price')}>
        <Field label={solo ? 'Entry fee per player ($)' : 'Entry fee per team ($)'} error={errors?.price} errorTestID="tournament-price-error">
          <TextBox
            // The text as typed, never a number per keystroke: "5." read back as "5", so 5.50 became $550.
            value={draft.priceText}
            onChangeText={v => update({ priceText: sanitizePriceInput(v) })}
            onBlur={() => update({ priceText: normalizePriceText(draft.priceText) })}
            placeholder="0 = free"
            keyboardType="decimal-pad"
            testID="tournament-price-input"
          />
        </Field>
      </View>
      {parsePrice(draft.priceText) !== null && (
        <Field label="Venmo handle (optional)">
          {/* The host form's Venmo field (#708): "@" then the handle. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.subtext }}>@</Text>
            <TextInput
              value={draft.venmoHandle}
              onChangeText={v => update({ venmoHandle: v.replace(/^@/, '') })}
              placeholder="your-venmo-username"
              placeholderTextColor={theme.colors.subtext}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Venmo handle"
              style={[shared.formFieldInput, { flex: 1 }]}
            />
          </View>
        </Field>
      )}
    </ScrollView>
  )
}
