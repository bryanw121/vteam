import React, { useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../../ui/Text'
import { BottomSheet } from '../../ui/BottomSheet'
import { Chip } from '../../ui'
import { FormField } from '../../ui/FormField'
import { Button } from '../../Button'
import { DatePickerField } from '../../DatePickerField'
import { CoverHero } from '../../event/EventHero'
import { SKILL_LEVEL_LABELS, shared, theme } from '../../../constants'
import { TOURNAMENT_STATUS_COPY } from '../../../constants/tournamentCopy'
import { TOURNAMENT_FORM_WORDS as W } from '../../../constants/tournamentFormErrors'
import { fieldDayLabel, fieldTimeLabel } from '../../../utils/whenFields'
import { formatLine, nightBefore, scoringLine } from '../../../utils/tournamentDraft'
import { baseScoring } from '../../../utils/tournamentPhases'
import type { TournamentPlanLineProps, TournamentPlaysStepProps } from '../../../types'
import { TextBox, Toggle } from './CreateBits'
import { FormatSheet } from './FormatSheet'
import { ScoringSheet } from './ScoringSheet'

type Sheet = 'format' | 'scoring' | 'closes' | 'levels' | null

/** One rule as a line: what it is set to now, and a tap to change it. */
function PlanLine({ title, sub, onPress, testID, error, errorTestID }: TournamentPlanLineProps) {
  return (
    <TouchableOpacity testID={testID} onPress={onPress} accessibilityRole="button" style={[shared.formField, { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text }}>{title}</Text>
        {error ? <Text style={shared.errorText} testID={errorTestID}>{error}</Text> : sub ? <Text style={shared.caption}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.subtext} />
    </TouchableOpacity>
  )
}

/** Step 2, already filled in: the cover players will see, then a line per rule. */
export function PlaysStep({ draft, update, errors, scroll, edit }: TournamentPlaysStepProps) {
  const [sheet, setSheet] = useState<Sheet>(null)
  const close = () => setSheet(null)
  const format = formatLine(draft)
  const scoring = scoringLine(baseScoring(draft), Object.keys(draft.phaseRules).length > 0)
  const closes = draft.registrationDeadline
  const levels = draft.skillLevels.map(l => SKILL_LEVEL_LABELS[l as keyof typeof SKILL_LEVEL_LABELS]).join(', ')
  const when = draft.startDate ? [fieldDayLabel(draft.startDate), draft.startTimeSet ? fieldTimeLabel(draft.startDate) : null] : []
  const line = [...when, draft.location.split(',')[0].trim()].filter(Boolean).join(' · ')

  return (
    <>
      <View style={{ borderRadius: theme.radius.lg, overflow: 'hidden', marginBottom: theme.spacing.xs }} testID="tournament-preview-cover">
        <CoverHero color={theme.colors.coverTournament} chip={`Tournament · ${TOURNAMENT_STATUS_COPY.published}`} title={draft.title || 'Untitled tournament'} />
      </View>
      <Text style={[shared.caption, { marginBottom: theme.spacing.md }]} testID="tournament-preview-line">{line || ' '}</Text>

      <PlanLine title={format.title} sub={format.sub} onPress={() => setSheet('format')} testID="tournament-line-format" />
      <PlanLine title={scoring.title} sub={scoring.sub} onPress={() => setSheet('scoring')} testID="tournament-line-scoring" />
      <View ref={scroll?.field('registrationDeadline')}>
        <PlanLine
          title={W.closes}
          sub={closes ? `${fieldDayLabel(closes)}, ${fieldTimeLabel(closes)}` : W.noDeadline}
          onPress={() => setSheet('closes')}
          testID="tournament-line-closes"
          error={errors?.registrationDeadline}
          errorTestID="tournament-deadline-error"
        />
      </View>
      <PlanLine title={W.levels} sub={levels || W.allLevels} onPress={() => setSheet('levels')} testID="tournament-line-levels" />
      <FormField>
        <Toggle value={draft.hasRefs} onChange={v => update({ hasRefs: v })} label={W.refs} />
      </FormField>
      <FormField label={W.note}>
        <TextBox value={draft.description} onChangeText={v => update({ description: v })} placeholder="Parking, food, what to bring" multiline testID="tournament-note" />
      </FormField>
      {edit && edit.players.length > 0 && (
        <FormField label="Host">
          <Text style={[shared.formFieldHint, { marginTop: 0, marginBottom: 8 }]}>
            Hand the tournament to a player who's signed up. They can edit it after you save.
          </Text>
          <View style={shared.chipRowWrap}>
            <Chip label="You" role="radio" active={edit.newHostId === null} onPress={() => edit.setNewHostId(null)} testID="tournament-host-me" />
            {edit.players.map(p => (
              <Chip key={p.id} label={p.name} role="radio" active={edit.newHostId === p.id} onPress={() => edit.setNewHostId(p.id)} testID="tournament-host-option" />
            ))}
          </View>
        </FormField>
      )}

      <BottomSheet visible={sheet === 'format'} onDismiss={close} title={W.format}>
        <FormatSheet draft={draft} update={update} />
        <Button label={W.done} onPress={close} testID="tournament-sheet-done" />
      </BottomSheet>
      <BottomSheet visible={sheet === 'scoring'} onDismiss={close} title={W.scoring}>
        <ScoringSheet draft={draft} update={update} />
        <Button label={W.done} onPress={close} testID="tournament-sheet-done" />
      </BottomSheet>
      <BottomSheet visible={sheet === 'closes'} onDismiss={close} title={W.closes}>
        <View style={{ gap: theme.spacing.md }}>
          {draft.startDate && (
            <View style={shared.chipRowWrap}>
              <Chip
                label={W.nightBefore}
                active={closes?.getTime() === nightBefore(draft.startDate).getTime()}
                onPress={() => update({ registrationDeadline: nightBefore(draft.startDate as Date) })}
                testID="tournament-night-before"
              />
            </View>
          )}
          <DatePickerField
            value={closes}
            onChange={d => update({ registrationDeadline: d })}
            onClear={() => update({ registrationDeadline: null })}
            placeholder={W.noDeadline}
            label={null}
          />
          <Button label={W.done} onPress={close} testID="tournament-sheet-done" />
        </View>
      </BottomSheet>
      <BottomSheet visible={sheet === 'levels'} onDismiss={close} title={W.levels}>
        <View style={[shared.chipRowWrap, { marginBottom: theme.spacing.md }]}>
          {Object.entries(SKILL_LEVEL_LABELS).map(([id, label]) => {
            const level = id as (typeof draft.skillLevels)[number]
            const active = draft.skillLevels.includes(level)
            return (
              // At least 44 pt wide, so a one-letter level ("A") is as easy to tap as the rest.
              <View key={id} style={{ minWidth: 44 }}>
                <Chip
                  label={label}
                  active={active}
                  onPress={() => update({ skillLevels: active ? draft.skillLevels.filter(l => l !== level) : [...draft.skillLevels, level] })}
                  testID={`tournament-skill-${id}`}
                />
              </View>
            )
          })}
        </View>
        <Button label={W.done} onPress={close} testID="tournament-sheet-done" />
      </BottomSheet>
    </>
  )
}
