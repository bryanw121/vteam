import React, { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput } from '../ui/Text'
import { BottomSheet } from '../ui'
import { Button } from '../Button'
import { shared, theme } from '../../constants'
import { TEAM_COPY } from '../../constants/payCopy'
import { canEditTeam, isOpenSpot } from '../../utils/teamPass'
import type { PayToJoinApi, TeamSpot } from '../../types'

type Props = { pay: PayToJoinApi; eventDate: string; cancelled: boolean }

/**
 * Your team (Dec 5 2026): the spots a Team pass holds, the viewer's own first. Each teammate spot
 * can be named, renamed or cleared (it stays held) until the game starts, paid or not.
 */
export function TeamPassCard({ pay, eventDate, cancelled }: Props) {
  const [editing, setEditing] = useState<TeamSpot | null>(null)
  if (!pay.isTeam || !pay.hold) return null
  const editable = canEditTeam(eventDate, Date.now(), cancelled)
  const total = pay.teamSpots.length + 1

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
          const open = isOpenSpot(spot.first_name)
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
              <Ionicons name={open ? 'person-add-outline' : 'person-circle-outline'} size={24} color={open ? theme.colors.subtext : theme.colors.text} aria-hidden />
              <Text style={[styles.name, open && styles.open]} numberOfLines={1}>{open ? TEAM_COPY.open : spot.first_name}</Text>
              {editable && <Ionicons name="create-outline" size={18} color={theme.colors.subtext} aria-hidden />}
            </Pressable>
          )
        })}
      </View>
      <Text style={styles.note}>{editable ? TEAM_COPY.tapToName : TEAM_COPY.locked}</Text>

      <RenameSheet spot={editing} onDismiss={() => setEditing(null)} onSave={async name => {
        if (!editing) return
        if (await pay.renameSpot(editing.id, name)) setEditing(null)
      }} />
    </View>
  )
}

function RenameSheet({ spot, onDismiss, onSave }: { spot: TeamSpot | null; onDismiss: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [forId, setForId] = useState<string | null>(null)
  if (spot && spot.id !== forId) {
    setForId(spot.id)
    setName(isOpenSpot(spot.first_name) ? '' : spot.first_name)
  }
  const save = async (value: string) => {
    setSaving(true)
    await onSave(value)
    setSaving(false)
  }
  return (
    <BottomSheet visible={!!spot} onDismiss={onDismiss} title={TEAM_COPY.renameTitle}>
      <View style={{ gap: theme.spacing.sm }}>
        <Text style={styles.label}>{TEAM_COPY.renameLabel}</Text>
        <TextInput
          testID="team-spot-name"
          value={name}
          onChangeText={setName}
          placeholder={TEAM_COPY.renamePlaceholder}
          placeholderTextColor={theme.colors.subtext}
          maxLength={40}
          autoCapitalize="words"
          autoFocus
          onSubmitEditing={() => { void save(name) }}
          style={styles.input}
        />
        <Button testID="team-spot-save" label={TEAM_COPY.save} loading={saving} onPress={() => { void save(name) }} />
        {spot && !isOpenSpot(spot.first_name) && (
          <Button testID="team-spot-clear" label={TEAM_COPY.clear} variant="ghost" onPress={() => { void save('') }} />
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
  name: { flex: 1, fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  open: { color: theme.colors.subtext, fontWeight: theme.font.weight.regular },
  label: { fontSize: theme.font.size.sm, color: theme.colors.subtext },
  input: { minHeight: 44, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, fontSize: theme.font.size.base, color: theme.colors.text, backgroundColor: theme.colors.background },
})
