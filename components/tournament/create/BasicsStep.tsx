import React, { useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../../ui/Text'
import { FormField } from '../../ui/FormField'
import { Spinner } from '../../ui/Spinner'
import { Button } from '../../Button'
import { LocationPickerField } from '../../LocationPickerField'
import { DayField, TimeField } from '../../host/WhenPickers'
import { hostStyles as host } from '../../host/hostStyles'
import { shared, theme } from '../../../constants'
import { HOST_FORM_COPY } from '../../../constants/hostFormErrors'
import { TOURNAMENT_CLUBS_ERROR } from '../../../constants/tournamentCopy'
import { TOURNAMENT_FORM_WORDS as W } from '../../../constants/tournamentFormErrors'
import { isClubRunner, withRoster, withStartDay } from '../../../utils/tournamentDraft'
import { Field, StepperRow, TextBox } from './CreateBits'
import { FeeField } from './FeeField'
import type { TournamentBasicsStepProps, WizardChoiceProps } from '../../../types'

const PLACES = 3
/** What save_tournament takes. */
const MAX_CLUBS = 10
const shortName = (display: string) => display.split(',')[0].trim() || display

/** Step 1, enough to publish: name, when, where, teams, the fee and who can see it. */
export function BasicsStep({ draft, update, userId, recentVenues, clubs, clubsLoading, clubsError, onRetryClubs, errors, scroll }: TournamentBasicsStepProps) {
  const solo = draft.teamMode === 'solo'
  const recent = recentVenues.slice(0, PLACES).map(v => v.display)
  const places = draft.location && !recent.includes(draft.location) ? [draft.location, ...recent.slice(0, PLACES - 1)] : recent
  // Only what is ticked limits it, so "My clubs only" can never be showing on a tournament everyone would see.
  const clubsOnly = draft.clubIds.length > 0
  const [exact, setExact] = useState(false)
  /** A time picked before the day waits for it: no day is ever assumed. */
  const [waiting, setWaiting] = useState<Date | null>(null)
  const at = (day: Date, time: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes()) // wall clock: the form's own value

  return (
    <>
      <View ref={scroll?.field('title')}>
        <Field label={W.name} error={errors?.title} errorTestID="tournament-title-error">
          <TextBox value={draft.title} onChangeText={v => update({ title: v })} placeholder="e.g. Summer Slam 2026" testID="tournament-title-input" />
        </Field>
      </View>

      <View ref={node => { scroll?.field('startDate')(node); scroll?.field('startTime')(node) }}>
        <FormField label={W.when} error={errors?.startDate ?? errors?.startTime} errorTestID="tournament-start-error">
          <View style={[host.boxes, { marginTop: 6 }]}>
            <DayField value={draft.startDate} onChange={d => update(waiting && !draft.startTimeSet ? { startDate: at(d, waiting), startTimeSet: true } : withStartDay(draft, d))} placeholder={W.pickDay} testID="tournament-day" />
            <TimeField
              value={draft.startTimeSet ? draft.startDate : waiting}
              onChange={t => { if (draft.startDate) update({ startDate: at(draft.startDate, t), startTimeSet: true }); else setWaiting(t) }}
              placeholder={W.pickTime}
              testID="tournament-time"
            />
          </View>
        </FormField>
      </View>

      <FormField label={HOST_FORM_COPY.where}>
        <View style={[host.row, { marginTop: 6 }]}>
          {places.map((name, i) => {
            const on = name === draft.location
            return (
              <TouchableOpacity
                key={name}
                testID={`tournament-place-${i}`}
                onPress={() => update({ location: on ? '' : name })}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                aria-pressed={on}
                accessibilityLabel={name}
                style={[host.pill, on && host.on]}
              >
                <Text style={[host.pillText, on && host.onText]}>{shortName(name)}</Text>
              </TouchableOpacity>
            )
          })}
          {/* Tournaments keep the place's name only. */}
          <LocationPickerField
            value={draft.location ? { display: draft.location, latitude: null, longitude: null } : null}
            onChange={loc => update({ location: loc.display })}
            userId={userId}
            recentVenues={[...recentVenues]}
            trigger={open => (
              <TouchableOpacity testID="location-picker-trigger" onPress={open} accessibilityRole="button" aria-haspopup="dialog" style={host.pill}>
                <Ionicons name="search" size={16} color={theme.colors.primaryText} />
                <Text style={[host.pillText, host.pillAction]}>{HOST_FORM_COPY.search}</Text>
              </TouchableOpacity>
            )}
          />
        </View>
      </FormField>

      <View ref={node => { scroll?.field('roster')(node); scroll?.field('teamSize')(node) }}>
        <FormField label={W.teams} error={errors?.roster ?? errors?.teamSize}>
          <Choice
            label={W.teams}
            options={[{ id: 'captains', label: W.captains, testID: 'team-mode-captains' }, { id: 'solo', label: W.solo, testID: 'team-mode-solo' }]}
            value={draft.teamMode}
            onChange={id => update({ teamMode: id as typeof draft.teamMode })}
          />
          {solo ? <Text style={[shared.formFieldHint, { marginBottom: theme.spacing.sm }]}>{W.soloNote}</Text> : (
            <StepperRow
              style={{ marginTop: theme.spacing.sm }}
              label={W.howMany}
              before={
                <TouchableOpacity
                  testID="tournament-no-limit"
                  onPress={() => update({ maxTeams: draft.maxTeams === null ? 8 : null })}
                  accessibilityRole="button"
                  accessibilityLabel="No limit on teams"
                  accessibilityState={{ selected: draft.maxTeams === null }}
                  aria-pressed={draft.maxTeams === null}
                  style={[host.pill, draft.maxTeams === null && host.on]}
                >
                  <Text style={[host.pillText, draft.maxTeams === null && host.onText]}>{HOST_FORM_COPY.noLimit}</Text>
                </TouchableOpacity>
              }
              value={draft.maxTeams}
              from={8}
              onChange={v => update({ maxTeams: v })}
              min={2} max={128}
            />
          )}
          <StepperRow
            style={{ marginTop: theme.spacing.sm }}
            label={W.each}
            value={solo ? draft.teamSize : draft.minRosterSize}
            onChange={v => update(solo ? { teamSize: v } : withRoster(draft, v))}
            min={solo ? 2 : 1} max={solo ? 9 : 20}
          />
          {!solo && (exact ? (
            <StepperRow
              style={{ marginTop: theme.spacing.sm }}
              label={W.most}
              value={draft.maxRosterSize}
              onChange={v => update({ maxRosterSize: v })}
              min={draft.minRosterSize} max={20}
            />
          ) : (
            <TouchableOpacity testID="tournament-roster-most" onPress={() => setExact(true)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
              <Text style={[shared.caption, { color: theme.colors.primaryText }]}>{`Up to ${draft.maxRosterSize} on a team. Change`}</Text>
            </TouchableOpacity>
          ))}
        </FormField>
      </View>

      <FeeField draft={draft} update={update} error={errors?.price} field={scroll?.field('price')} />

      {/* Only someone in a club has a choice to make. */}
      {(clubsLoading || clubsError || clubs.length > 0) && (
        <FormField label={W.who}>
          {clubsLoading && clubs.length === 0 ? <Spinner label="Loading your clubs" /> : clubsError ? (
            <View style={{ gap: 8, alignItems: 'flex-start', marginTop: theme.spacing.sm }}>
              <Text style={shared.formFieldHint}>{TOURNAMENT_CLUBS_ERROR}</Text>
              <Button label="Try again" variant="secondary" onPress={onRetryClubs} />
            </View>
          ) : (
            <>
              <Choice
                label={W.who}
                options={[{ id: 'everyone', label: W.everyone, testID: 'tournament-who-everyone' }, { id: 'clubs', label: clubs.length === 1 ? W.myClub : W.myClubs, testID: 'tournament-who-clubs' }]}
                value={clubsOnly ? 'clubs' : 'everyone'}
                onChange={id => update({ clubIds: id === 'clubs' ? clubs.slice(0, MAX_CLUBS).map(c => c.id) : [] })}
              />
              {clubsOnly && (
                <View style={{ gap: 8, marginTop: theme.spacing.sm }}>
                  {clubs.map(c => {
                    const on = draft.clubIds.includes(c.id)
                    return (
                      <TouchableOpacity
                        key={c.id}
                        testID="tournament-club-option"
                        role="checkbox"
                        aria-checked={on}
                        disabled={!on && draft.clubIds.length >= MAX_CLUBS}
                        onPress={() => update({ clubIds: on ? draft.clubIds.filter(id => id !== c.id) : [...draft.clubIds, c.id] })}
                        style={[host.box, { flexBasis: 'auto' }, on && { backgroundColor: theme.colors.primarySoft }]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={host.pillText}>{c.name}</Text>
                          {isClubRunner(c.role) && <Text style={shared.caption}>You run it</Text>}
                        </View>
                        <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={on ? theme.colors.primaryText : theme.colors.subtext} />
                      </TouchableOpacity>
                    )
                  })}
                </View>
              )}
            </>
          )}
        </FormField>
      )}
    </>
  )
}

/** Two answers side by side, one of them picked. */
function Choice({ label, options, value, onChange }: WizardChoiceProps) {
  return (
    <View style={[host.row, { marginTop: 6 }]} accessibilityRole="radiogroup" aria-label={label}>
      {options.map(o => {
        const on = o.id === value
        return (
          <TouchableOpacity
            key={o.id}
            testID={o.testID}
            onPress={() => { if (!on) onChange(o.id) }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            style={[host.pill, { flexGrow: 1 }, on && host.on]}
          >
            <Text style={[host.pillText, on && host.onText]}>{o.label}</Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}
