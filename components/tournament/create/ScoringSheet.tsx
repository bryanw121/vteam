import React, { useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, useWrappingRow } from '../../ui/Text'
import { IconButton } from '../../ui'
import { shared, theme } from '../../../constants'
import { TIEBREAKER_LABELS } from '../../../constants/tournamentCopy'
import { TOURNAMENT_FORM_WORDS as W } from '../../../constants/tournamentFormErrors'
import { SCORING_PRESETS, formatHasBracket, moveItem, presetOf } from '../../../utils/tournamentDraft'
import { baseScoring, phasesFor } from '../../../utils/tournamentPhases'
import type { PhaseScoring, TournamentPhase, TournamentStepProps } from '../../../types'
import { PickRow, StepperRow, Toggle } from './CreateBits'

const STEPPERS: { key: keyof PhaseScoring; label: string; min: number; max: number }[] = [
  { key: 'winningScore',     label: 'Points to win a set', min: 5, max: 50 },
  { key: 'decidingSetScore', label: 'Last set to',         min: 5, max: 30 },
  { key: 'winByMargin',      label: 'Win by',              min: 1, max: 5 },
  { key: 'startingScore',    label: 'Start at',            min: 0, max: 20 },
]
const ROW = { paddingVertical: 6 } as const

/** One part's scoring: sets, targets, win by, the start and an optional cap. */
function ScoringFields({ value, onChange }: { value: PhaseScoring; onChange: (next: PhaseScoring) => void }) {
  const set = (patch: Partial<PhaseScoring>) => onChange({ ...value, ...patch })
  return (
    <View>
      <StepperRow style={ROW} label="Sets to win a match" sub={value.setsToWin === 1 ? 'One set' : `Best of ${value.setsToWin * 2 - 1}`} value={value.setsToWin} onChange={v => set({ setsToWin: v })} min={1} max={3} />
      {STEPPERS.map(row => (
        <StepperRow key={row.key} style={ROW} label={row.label} value={value[row.key] as number} onChange={v => set({ [row.key]: v })} min={row.min} max={row.max} />
      ))}
      <Toggle value={value.pointCap !== null} onChange={v => set({ pointCap: v ? Math.max(value.winningScore + 2, 27) : null })} label="Point cap" sub="The set ends there, whatever the margin" />
      {value.pointCap !== null && (
        <StepperRow style={ROW} label="Cap at" value={value.pointCap} onChange={v => set({ pointCap: v })} min={value.winningScore} max={60} />
      )}
    </View>
  )
}

/** Scoring: a common one in a tap, or the organizer's own; later rounds can differ (#404); how ties are broken. */
export function ScoringSheet({ draft, update }: TournamentStepProps) {
  const base = baseScoring(draft)
  const preset = presetOf(base)
  const [own, setOwn] = useState(preset === null)
  const [ties, setTies] = useState(false)
  const custom = own || preset === null
  const [first, ...later] = phasesFor(draft.format, formatHasBracket(draft.format) ? draft.bracketType : null)
  // The arrows drop under a tie rule's words when big text leaves no room beside them (#605).
  const wraps = useWrappingRow(80, 30)

  function setPhase(key: TournamentPhase, value: PhaseScoring | null) {
    const next = { ...draft.phaseRules }
    if (value) next[key] = value
    else delete next[key]
    update({ phaseRules: next })
  }

  return (
    <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.md }}>
      <View style={{ gap: theme.spacing.sm }} accessibilityRole="radiogroup" aria-label="Scoring">
        {SCORING_PRESETS.map(p => (
          <PickRow key={p.id} label={p.label} sub={p.sub} on={!custom && preset === p.id} onPress={() => { setOwn(false); update(p.rules) }} testID={`tournament-scoring-${p.id}`} />
        ))}
        <PickRow label={W.own} sub="Points, win by, cap, starting score" on={custom} onPress={() => setOwn(true)} testID="tournament-scoring-own" />
      </View>
      {custom && <ScoringFields value={base} onChange={v => update(v)} />}

      {later.map(tab => {
        const key = tab.key as TournamentPhase
        const its = draft.phaseRules[key] ?? null
        return (
          <View key={key} testID={`rules-phase-${key}`}>
            <Toggle value={!!its} onChange={v => setPhase(key, v ? base : null)} label={`Different scoring: ${tab.label.toLowerCase()}`} sub={its ? undefined : `Same as ${first.label.toLowerCase()}`} />
            {its && <ScoringFields value={its} onChange={v => setPhase(key, v)} />}
          </View>
        )
      })}

      <View>
        <TouchableOpacity
          testID="tournament-ties"
          onPress={() => setTies(!ties)}
          accessibilityRole="button"
          aria-expanded={ties}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm }}
        >
          <Text style={{ flex: 1, fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.md, color: theme.colors.text }}>How ties are broken</Text>
          <Ionicons name={ties ? 'chevron-up' : 'chevron-down'} size={18} color={theme.colors.subtext} />
        </TouchableOpacity>
        {ties && (
          <>
            <Text style={[shared.formFieldHint, { marginTop: 0, marginBottom: 8 }]}>Teams rank by wins. When they're level, these decide, top first.</Text>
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
          </>
        )}
      </View>
    </View>
  )
}
