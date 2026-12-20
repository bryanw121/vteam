import React, { useState } from 'react'
import { View, ScrollView } from 'react-native'
import { Text, useWrappingRow } from '../../ui/Text'
import { theme, shared } from '../../../constants'
import { TIEBREAKER_LABELS } from '../../../constants/tournamentCopy'
import { Chip, IconButton } from '../../ui'
import { formatHasBracket, moveItem } from '../../../utils/tournamentDraft'
import { baseScoring, describeScoring, phasesFor, type PhaseTab } from '../../../utils/tournamentPhases'
import { StepperRow, SectionLabel, Toggle } from './CreateBits'
import { FormField } from '../../ui/FormField'
import type { PhaseScoring, TournamentPhase, TournamentStepProps } from '../../../types'

const STEPPERS: { key: keyof PhaseScoring; label: string; sub: string; min: number; max: number }[] = [
  { key: 'startingScore',    label: 'Starting score',      sub: 'e.g. 0, or 4 for a 4–4 start', min: 0, max: 20 },
  { key: 'winningScore',     label: 'Points to win a set', sub: 'e.g. 25',                     min: 5, max: 50 },
  { key: 'decidingSetScore', label: 'Deciding set to',     sub: 'e.g. 15',                     min: 5, max: 30 },
  { key: 'winByMargin',      label: 'Win by',              sub: '2, or 1 for next point wins', min: 1, max: 5 },
]

/** A row of the scoring card, with a line under it. */
const RULED = { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.border } as const

/** One phase's scoring: start, target, deciding set, win by, sets and cap. */
function ScoringFields({ value, onChange, disabled }: { value: PhaseScoring; onChange: (next: PhaseScoring) => void; disabled?: boolean }) {
  const set = (patch: Partial<PhaseScoring>) => onChange({ ...value, ...patch })
  return (
    <View style={disabled ? { opacity: 0.5 } : undefined} pointerEvents={disabled ? 'none' : 'auto'}>
      {STEPPERS.map(row => (
        <StepperRow key={row.key} style={RULED} label={row.label} sub={row.sub} value={value[row.key] as number} onChange={v => set({ [row.key]: v })} min={row.min} max={row.max} />
      ))}
      <StepperRow style={RULED} label="Sets to win a match" sub={value.setsToWin === 1 ? 'One set' : `Best of ${value.setsToWin * 2 - 1}`} value={value.setsToWin} onChange={v => set({ setsToWin: v })} min={1} max={3} />
      <View style={{ paddingTop: 10 }}>
        <Toggle
          value={value.pointCap !== null}
          onChange={v => set({ pointCap: v ? Math.max(value.winningScore + 2, 27) : null })}
          label="Point cap"
          sub="The set ends at the cap, whatever the margin"
        />
        {value.pointCap !== null && (
          <StepperRow style={{ marginTop: 10 }} label="Cap at" value={value.pointCap} onChange={v => set({ pointCap: v })} min={value.winningScore} max={60} />
        )}
      </View>
    </View>
  )
}

/** Wizard step 4: scoring per phase (pool play, bracket, losers bracket, final; #404), tiebreakers. */
export function RulesStep({ draft, heading, update }: TournamentStepProps) {
  const tabs = phasesFor(draft.format, formatHasBracket(draft.format) ? draft.bracketType : null)
  const [tabKey, setTabKey] = useState<PhaseTab['key']>('base')
  const tab = tabs.find(t => t.key === tabKey) ?? tabs[0]
  const base = baseScoring(draft)
  // The arrows drop under a tie rule's words when big text leaves no room beside them (#605).
  const wraps = useWrappingRow(80, 30)
  const custom = tab.key === 'base' ? null : draft.phaseRules[tab.key] ?? null

  function setPhase(key: TournamentPhase, value: PhaseScoring | null) {
    const next = { ...draft.phaseRules }
    if (value) next[key] = value
    else delete next[key]
    update({ phaseRules: next })
  }

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={shared.scrollContent} showsVerticalScrollIndicator={false}>
      {heading}
      <SectionLabel label="Scoring" />
      {tabs.length > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }} role="radiogroup" aria-label="Scoring for">
          {tabs.map(t => (
            <Chip
              key={t.key}
              label={t.label}
              active={t.key === tab.key}
              role="radio"
              onPress={() => setTabKey(t.key)}
              testID={`rules-phase-${t.key}`}
            />
          ))}
        </View>
      )}
      <FormField>
        {tab.key === 'base' ? (
          <ScoringFields value={base} onChange={v => update(v)} />
        ) : (
          <>
            <Toggle
              value={!custom}
              onChange={same => setPhase(tab.key as TournamentPhase, same ? null : base)}
              label={`Same as ${tabs[0].label.toLowerCase()}`}
              sub={custom ? `${tab.label} has its own rules` : describeScoring(base)}
            />
            {custom && (
              <View style={{ marginTop: 8 }}>
                <ScoringFields value={custom} onChange={v => setPhase(tab.key as TournamentPhase, v)} />
              </View>
            )}
          </>
        )}
      </FormField>

      <FormField label="Tie rules">
        <Text style={[shared.formFieldHint, { marginTop: 0, marginBottom: 8 }]}>
          Teams rank by wins. When they're level, these break the tie, top first. Teams level on all of them share the place.
        </Text>
        {draft.tiebreakers.map((key, i) => (
          <View key={key} style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 }, wraps.row]}>
            <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, wraps.words]}>
              <Text style={{ minWidth: 22, fontFamily: theme.fonts.display, fontSize: theme.font.size.md, color: theme.colors.subtext }}>{i + 1}</Text>
              <Text style={{ flex: 1, fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.md, color: theme.colors.text }}>{TIEBREAKER_LABELS[key]}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconButton icon="chevron-up" size={44} label={`Move ${TIEBREAKER_LABELS[key]} up`} onPress={() => update({ tiebreakers: moveItem(draft.tiebreakers, i, -1) })} />
              <IconButton icon="chevron-down" size={44} label={`Move ${TIEBREAKER_LABELS[key]} down`} onPress={() => update({ tiebreakers: moveItem(draft.tiebreakers, i, 1) })} />
            </View>
          </View>
        ))}
        {formatHasBracket(draft.format) && draft.bracketType === 'single' && (
          <View style={{ marginTop: 12 }}>
            <Toggle
              value={draft.thirdPlaceMatch}
              onChange={v => update({ thirdPlaceMatch: v })}
              label="Play a third-place match"
              sub="Off: both semifinal losers share third place"
            />
          </View>
        )}
      </FormField>
    </ScrollView>
  )
}
