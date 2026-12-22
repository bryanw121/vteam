import React from 'react'
import { View, ScrollView, TouchableOpacity } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../../ui/Text'
import { theme, shared, SKILL_LEVEL_LABELS } from '../../../constants'
import { TOURNAMENT_CLUBS_ERROR, TOURNAMENT_CLUBS_LINKED_HINT, TOURNAMENT_CLUBS_OPEN_HINT } from '../../../constants/tournamentCopy'
import { isClubRunner } from '../../../utils/tournamentDraft'
import { DatePickerField } from '../../DatePickerField'
import { LocationPickerField } from '../../LocationPickerField'
import { useSession } from '../../../contexts/session'
import { Button } from '../../Button'
import { Spinner } from '../../ui/Spinner'
import { Field, TextBox } from './CreateBits'
import { Chip } from '../../ui'
import { FormField } from '../../ui/FormField'
import type { TournamentBasicsStepProps } from '../../../types'

/** Wizard step 1: name, description, linked clubs (optional, #401), skill levels, when and where. */
export function BasicsStep({ draft, heading, update, clubs, clubsLoading, clubsError, onRetryClubs, errors, scroll }: TournamentBasicsStepProps) {
  const { userId } = useSession()
  return (
    <ScrollView ref={scroll?.scrollRef} style={{ flex: 1 }} contentContainerStyle={shared.scrollContent} showsVerticalScrollIndicator={false}>
      {heading}
      <View ref={scroll?.field('title')}>
        <Field label="Tournament name" error={errors?.title} errorTestID="tournament-title-error">
          <TextBox value={draft.title} onChangeText={v => update({ title: v })} placeholder="e.g. Summer Slam 2026" />
        </Field>
      </View>
      <Field label="Description">
        <TextBox value={draft.description} onChangeText={v => update({ description: v })} placeholder="What should players know?" multiline />
      </Field>

      <FormField label="Clubs (optional)">
        <Text style={[shared.formFieldHint, { marginTop: 0, marginBottom: 10 }]}>
          {draft.clubIds.length ? TOURNAMENT_CLUBS_LINKED_HINT : TOURNAMENT_CLUBS_OPEN_HINT}
        </Text>
        {clubsLoading && clubs.length === 0
          ? <Spinner label="Loading your clubs" />
          : clubsError
          ? <View style={{ gap: 8, alignItems: 'flex-start' }}>
              <Text style={shared.formFieldHint}>{TOURNAMENT_CLUBS_ERROR}</Text>
              <Button label="Try again" variant="secondary" onPress={onRetryClubs} />
            </View>
          : clubs.length > 0 && (
            <View style={{ gap: 8 }}>
              {clubs.map(c => {
                const on = draft.clubIds.includes(c.id)
                return (
                  <TouchableOpacity
                    key={c.id}
                    testID="tournament-club-option"
                    role="checkbox"
                    aria-checked={on}
                    onPress={() => update({ clubIds: on ? draft.clubIds.filter(id => id !== c.id) : [...draft.clubIds, c.id] })}
                    style={{
                      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44,
                      paddingHorizontal: 12, paddingVertical: 10, borderRadius: theme.radius.md,
                      backgroundColor: on ? theme.colors.primarySoft : theme.colors.background,
                      borderWidth: 1.5,
                      borderColor: on ? theme.colors.primary : theme.colors.border,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.md, color: theme.colors.text }}>{c.name}</Text>
                      {isClubRunner(c.role) && (
                        <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, color: theme.colors.subtext }}>You run it</Text>
                      )}
                    </View>
                    <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={on ? theme.colors.primaryText : theme.colors.subtext} />
                  </TouchableOpacity>
                )
              })}
            </View>
          )
        }
      </FormField>

      <FormField label="Skill level">
        <View style={shared.chipRowWrap}>
          {Object.entries(SKILL_LEVEL_LABELS).map(([id, label]) => ({ id: id as (typeof draft.skillLevels)[number], label })).map(opt => {
            const active = draft.skillLevels.includes(opt.id)
            return (
              // At least 44 pt wide, so a one-letter level ("A") is as easy to tap as the rest.
              <View key={opt.id} style={{ minWidth: 44 }}>
              <Chip
                label={opt.label}
                active={active}
                onPress={() => update({
                  skillLevels: active
                    ? draft.skillLevels.filter(l => l !== opt.id)
                    : [...draft.skillLevels, opt.id],
                })}
                testID={`tournament-skill-${opt.id}`}
              />
              </View>
            )
          })}
        </View>
      </FormField>

      <Field label="Location">
        {/* Google place search with matches as you type, like the event host form (#401). Tournaments keep the name only. */}
        <LocationPickerField
          value={draft.location ? { display: draft.location, latitude: null, longitude: null } : null}
          onChange={loc => update({ location: loc.display })}
          userId={userId}
          placeholder="Gym name, address…"
        />
      </Field>
      <View ref={scroll?.field('startDate')}>
        <Field label="Start date & time" error={errors?.startDate} errorTestID="tournament-start-error">
          <DatePickerField
            value={draft.startDate}
            onChange={d => update({ startDate: d })}
            placeholder="Pick a date"
            label={null}
          />
        </Field>
      </View>
      <View ref={scroll?.field('registrationDeadline')}>
        <Field label="Registration deadline" error={errors?.registrationDeadline} errorTestID="tournament-deadline-error">
          <DatePickerField
            value={draft.registrationDeadline}
            onChange={d => update({ registrationDeadline: d })}
            onClear={() => update({ registrationDeadline: null })}
            placeholder="Optional"
            label={null}
          />
        </Field>
      </View>
    </ScrollView>
  )
}
