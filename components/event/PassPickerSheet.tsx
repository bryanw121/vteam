import React, { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput } from '../ui/Text'
import { BottomSheet } from '../ui'
import { Button } from '../Button'
import { theme } from '../../constants'
import { TEAM_COPY } from '../../constants/payCopy'
import { formatCents } from '../../utils/price'
import { teamFits, teamSavingsCents, teammateNames } from '../../utils/teamPass'
import type { PassChoice, PayToJoinApi } from '../../types'

type Props = {
  pay: PayToJoinApi
  /** Spots left in the game; null when it has no limit. */
  spotsLeft: number | null
  /** Join with the Individual pass (the game's usual Join). */
  onJoinIndividual: () => void
  joining: boolean
}

/**
 * Join on a game with a Team pass (Dec 5 2026): Individual or Team pass, then for a team the
 * teammates' names (optional: every spot is held either way, and names can change until the
 * game starts). A Team pass that needs more spots than are left can't be picked.
 */
export function PassPickerSheet({ pay, spotsLeft, onJoinIndividual, joining }: Props) {
  const team = pay.teamPass
  const single = pay.link?.price_cents ?? null
  const fits = !!team && teamFits(team, spotsLeft)
  const [choice, setChoice] = useState<PassChoice>('individual')
  const [names, setNames] = useState<string[]>([])
  const [holding, setHolding] = useState(false)
  useEffect(() => { if (pay.passSheetOpen) { setChoice('individual'); setNames([]) } }, [pay.passSheetOpen])
  if (!team || single == null) return null

  const savings = teamSavingsCents(team, single)
  const go = async () => {
    if (choice === 'individual') { pay.closePassSheet(); onJoinIndividual(); return }
    setHolding(true)
    await pay.joinTeam(teammateNames(names, team.spots))
    setHolding(false)
  }

  return (
    <BottomSheet visible={pay.passSheetOpen} onDismiss={pay.closePassSheet} title={TEAM_COPY.pickTitle}>
      <View style={{ gap: theme.spacing.sm }} role="radiogroup" aria-label={TEAM_COPY.pickTitle}>
        <PassOption
          testID="pass-individual"
          selected={choice === 'individual'}
          title={TEAM_COPY.individual}
          note={TEAM_COPY.individualNote}
          price={formatCents(single)}
          onPress={() => setChoice('individual')}
        />
        <PassOption
          testID="pass-team"
          selected={choice === 'team'}
          disabled={!fits}
          title={TEAM_COPY.team}
          note={fits ? TEAM_COPY.teamNote(team.spots) : TEAM_COPY.needs(team.spots, spotsLeft ?? 0)}
          extra={fits && savings > 0 ? TEAM_COPY.savesSingles(formatCents(savings), team.spots) : null}
          price={formatCents(team.price_cents)}
          onPress={() => setChoice('team')}
        />
      </View>

      {choice === 'team' && (
        <View style={styles.names} testID="pass-team-names">
          <Text style={styles.label}>{TEAM_COPY.namesLabel}</Text>
          {Array.from({ length: team.spots - 1 }, (_, i) => (
            <TextInput
              key={i}
              testID={`pass-teammate-${i + 1}`}
              value={names[i] ?? ''}
              onChangeText={v => setNames(prev => { const next = [...prev]; next[i] = v; return next })}
              placeholder={TEAM_COPY.teammate(i + 1)}
              placeholderTextColor={theme.colors.subtext}
              maxLength={40}
              autoCapitalize="words"
              accessibilityLabel={TEAM_COPY.teammate(i + 1)}
              style={styles.input}
            />
          ))}
          <Text style={styles.note}>{TEAM_COPY.namesNote}</Text>
        </View>
      )}

      <View style={{ marginTop: theme.spacing.md }}>
        <Button
          testID="pass-continue"
          needsConnection="label"
          label={choice === 'team' ? TEAM_COPY.holdTeam(team.spots, formatCents(team.price_cents)) : TEAM_COPY.joinIndividual(formatCents(single))}
          loading={holding || joining}
          onPress={() => { void go() }}
        />
      </View>
    </BottomSheet>
  )
}

function PassOption({ testID, selected, disabled = false, title, note, extra = null, price, onPress }: {
  testID: string; selected: boolean; disabled?: boolean; title: string; note: string; extra?: string | null; price: string; onPress: () => void
}) {
  return (
    <Pressable
      testID={testID}
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={[styles.option, selected && styles.optionOn, disabled && styles.optionOff]}
    >
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? theme.colors.primaryText : theme.colors.subtext} aria-hidden />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.note}>{note}</Text>
        {extra && (
          <View style={styles.save}>
            <Text style={styles.saveText}>{extra}</Text>
          </View>
        )}
      </View>
      <Text style={styles.price}>{price}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 64, paddingVertical: 12, paddingHorizontal: 14, borderRadius: theme.radius.md, borderWidth: 2, borderColor: theme.colors.border, backgroundColor: theme.colors.card },
  optionOn: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
  optionOff: { opacity: 0.55 },
  title: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.bold, color: theme.colors.text },
  note: { fontSize: theme.font.size.smd, color: theme.colors.subtext },
  price: { fontSize: theme.font.size.lg, fontWeight: theme.font.weight.bold, color: theme.colors.text, fontVariant: ['tabular-nums'] },
  save: { alignSelf: 'flex-start', marginTop: 4, borderRadius: theme.radius.full, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: theme.colors.toastSuccessBg },
  saveText: { fontSize: theme.font.size.sm, fontWeight: theme.font.weight.semibold, color: theme.colors.success },
  names: { gap: theme.spacing.xs, marginTop: theme.spacing.md },
  label: { fontSize: theme.font.size.sm, fontWeight: theme.font.weight.semibold, color: theme.colors.subtext },
  input: { minHeight: 44, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, fontSize: theme.font.size.base, color: theme.colors.text, backgroundColor: theme.colors.background },
})
