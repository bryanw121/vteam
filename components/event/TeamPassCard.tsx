import React, { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput } from '../ui/Text'
import { BottomSheet, useConfirmDialog } from '../ui'
import { Button } from '../Button'
import { shared, theme } from '../../constants'
import { PLUS_ONE_COPY, TEAM_COPY } from '../../constants/payCopy'
import { PlayerPicker } from './PlayerPicker'
import { ProfileAvatar } from '../ProfileAvatar'
import { canCreditSpot, canEditTeam, isOpenSpot } from '../../utils/teamPass'
import type { PayToJoinApi, PlayerPickerProps, TeamSpot } from '../../types'

type Props = {
  pay: PayToJoinApi
  eventDate: string
  cancelled: boolean
  tournament: boolean
  /** The host's first name, for the credit note. */
  hostName: string
  /** Players attending the game (and the viewer): not offered for a spot. */
  inGame: string[]
  /** The player picker's state (`usePlayerPicker`), called only while a spot is being named. */
  usePlayerPicker: PlayerPickerProps['usePlayerPicker']
}

/**
 * Your team (Dec 5 2026): the spots a Team pass holds, the viewer's own first. Each teammate spot
 * can be named, renamed or cleared (it stays held) until the game starts, paid or not.
 */
export function TeamPassCard({ pay, eventDate, cancelled, tournament, hostName, inGame, usePlayerPicker }: Props) {
  const [editing, setEditing] = useState<TeamSpot | null>(null)
  const confirm = useConfirmDialog('team-credit')
  if (!pay.isTeam || !pay.hold) return null
  const editable = canEditTeam(eventDate, Date.now(), cancelled)
  const total = pay.teamSpots.length + 1
  const creditable = canCreditSpot(eventDate, Date.now(), { cancelled, tournament, paid: !!pay.hold.paid_at })

  return (
    <View style={shared.evCard} testID="team-pass-card">
      <View style={styles.head}>
        <View style={styles.tile}>
          <Ionicons name="people" size={20} color={theme.colors.primaryText} aria-hidden />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>{TEAM_COPY.yourTeam}</Text>
          <Text style={styles.note}>{TEAM_COPY.teamSize(total)}</Text>
        </View>
      </View>

      <View style={{ gap: 2 }} role="list">
        <View style={styles.row} role="listitem">
          <Ionicons name="person-circle" size={24} color={theme.colors.primaryText} aria-hidden />
          <Text style={styles.name}>{TEAM_COPY.you}</Text>
        </View>
        {pay.teamSpots.map((spot, i) => {
          const open = spot.kind === 'name' && isOpenSpot(spot.first_name)
          return (
            <Pressable
              key={spot.id}
              testID={`team-spot-${i + 1}`}
              role="listitem"
              accessibilityRole="button"
              accessibilityLabel={open ? `${TEAM_COPY.open} ${i + 1}` : spot.first_name}
              accessibilityHint={editable ? TEAM_COPY.renameTitle : undefined}
              disabled={!editable}
              onPress={() => setEditing(spot)}
              style={styles.row}
            >
              {spot.kind === 'player'
                ? <ProfileAvatar uri={spot.player?.avatar_url ?? null} border={null} size={24} />
                : <Ionicons name={open ? 'person-add-outline' : 'person-circle-outline'} size={24} color={open ? theme.colors.subtext : theme.colors.text} aria-hidden />}
              <View style={styles.who}>
                <Text style={[styles.name, open && styles.open]}>{open ? TEAM_COPY.open : spot.first_name}</Text>
                {spot.kind === 'player' && <Text style={styles.tag}>{PLUS_ONE_COPY.onVteam}</Text>}
              </View>
              {editable && <Ionicons name="create-outline" size={18} color={theme.colors.subtext} aria-hidden />}
            </Pressable>
          )
        })}
      </View>
      <Text style={styles.note}>{editable ? TEAM_COPY.tapToName : TEAM_COPY.locked}</Text>

      <SpotSheet
        spot={editing}
        inGame={inGame}
        usePlayerPicker={usePlayerPicker}
        onCredit={creditable ? () => {
          const spot = editing
          if (!spot) return
          setEditing(null)
          confirm.ask({
            title: TEAM_COPY.creditTitle,
            body: TEAM_COPY.creditBody(total - 1, hostName),
            confirmLabel: TEAM_COPY.takeCredit,
            destructive: false,
            onConfirm: async () => { await pay.creditSpot(spot.id) },
          })
        } : null}
        onDismiss={() => setEditing(null)}
        onSave={async name => {
          if (!editing) return
          if (await pay.renameSpot(editing.id, name)) setEditing(null)
        }}
        onPickPlayer={async playerId => {
          if (!editing) return
          if (await pay.setSpotPlayer(editing.id, playerId)) setEditing(null)
        }}
        onRemovePlayer={async () => {
          if (!editing) return
          if (await pay.removeSpotPlayer(editing.id)) setEditing(null)
        }}
      />
      {confirm.dialog}
    </View>
  )
}

/** A team spot: a VTeam player (or take them off), or just a name. */
function SpotSheet({ spot, inGame, usePlayerPicker, onCredit, onDismiss, onSave, onPickPlayer, onRemovePlayer }: {
  spot: TeamSpot | null
  inGame: string[]
  usePlayerPicker: PlayerPickerProps['usePlayerPicker']
  /** Set when an empty spot can be turned into credit (paid, 24+ hours before open play). */
  onCredit: (() => void) | null
  onDismiss: () => void
  onSave: (name: string) => Promise<void>
  onPickPlayer: (playerId: string) => Promise<void>
  onRemovePlayer: () => Promise<void>
}) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [forId, setForId] = useState<string | null>(null)
  if (spot && spot.id !== forId) {
    setForId(spot.id)
    setName(spot.kind === 'name' && !isOpenSpot(spot.first_name) ? spot.first_name : '')
  }
  const save = async (value: string) => {
    setSaving(true)
    await onSave(value)
    setSaving(false)
  }
  const run = async (fn: () => Promise<void>) => {
    setSaving(true)
    await fn()
    setSaving(false)
  }
  if (spot?.kind === 'player') {
    return (
      <BottomSheet visible onDismiss={onDismiss} title={spot.first_name}>
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={styles.note}>{PLUS_ONE_COPY.onVteamNote}</Text>
          <Button testID="team-spot-remove-player" needsConnection="dim" label={PLUS_ONE_COPY.remove} variant="secondary" loading={saving} onPress={() => { void run(onRemovePlayer) }} />
        </View>
      </BottomSheet>
    )
  }
  return (
    <BottomSheet visible={!!spot} onDismiss={onDismiss} title={TEAM_COPY.renameTitle}>
      <View style={{ gap: theme.spacing.sm }}>
        <PlayerPicker exclude={inGame} busy={saving} usePlayerPicker={usePlayerPicker} onPick={p => { void run(() => onPickPlayer(p.id)) }} />
        <Text style={[styles.label, { marginTop: theme.spacing.sm }]}>{PLUS_ONE_COPY.notOnVteam}</Text>
        <TextInput
          testID="team-spot-name"
          value={name}
          onChangeText={setName}
          placeholder={PLUS_ONE_COPY.justName}
          placeholderTextColor={theme.colors.subtext}
          maxLength={40}
          autoCapitalize="words"
          accessibilityLabel={PLUS_ONE_COPY.justName}
          onSubmitEditing={() => { void save(name) }}
          style={styles.input}
        />
        <Button testID="team-spot-save" needsConnection="dim" label={TEAM_COPY.save} loading={saving} onPress={() => { void save(name) }} />
        {spot && !isOpenSpot(spot.first_name) && (
          <Button testID="team-spot-clear" needsConnection="dim" label={TEAM_COPY.clear} variant="ghost" onPress={() => { void save('') }} />
        )}
        {spot && isOpenSpot(spot.first_name) && onCredit && (
          <Button testID="team-spot-credit" needsConnection="dim" label={TEAM_COPY.takeCredit} icon="ticket-outline" variant="secondary" onPress={onCredit} />
        )}
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginBottom: theme.spacing.xs },
  tile: { width: 40, height: 40, borderRadius: theme.radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primarySoft },
  title: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.bold, color: theme.colors.text },
  note: { fontSize: theme.font.size.smd, color: theme.colors.subtext },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 44 },
  /** The tag drops under the name when both don't fit (big text, #605). */
  who: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: theme.spacing.sm },
  name: { flexGrow: 1, flexShrink: 1, fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  open: { color: theme.colors.subtext, fontWeight: theme.font.weight.regular },
  label: { fontSize: theme.font.size.sm, color: theme.colors.subtext },
  tag: { fontSize: theme.font.size.sm, fontWeight: theme.font.weight.semibold, color: theme.colors.primaryText },
  input: { minHeight: 44, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, fontSize: theme.font.size.base, color: theme.colors.text, backgroundColor: theme.colors.background },
})
