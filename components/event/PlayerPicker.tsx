import React from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Text, TextInput } from '../ui/Text'
import { Spinner } from '../ui'
import { ProfileAvatar } from '../ProfileAvatar'
import { theme } from '../../constants'
import { PLUS_ONE_COPY } from '../../constants/payCopy'
import type { PickerPlayer, PlayerPickerProps } from '../../types'

/**
 * Pick a VTeam player for a +1 or a team spot (Dec 5 2026): friends first, then anyone the
 * search finds (the server lets you add friends and people you've played with). What it lists comes
 * from `usePlayerPicker`, handed in by the screen and called once here, so my friends are read
 * only when the picker opens.
 */
export function PlayerPicker({ exclude, onPick, busy = false, usePlayerPicker }: PlayerPickerProps) {
  const { query, setQuery, searching, rows } = usePlayerPicker(exclude)

  return (
    <View style={{ gap: theme.spacing.xs }} testID="player-picker">
      <Text style={styles.heading}>{PLUS_ONE_COPY.onVteam}</Text>
      <TextInput
        testID="player-picker-search"
        value={query}
        onChangeText={setQuery}
        placeholder={PLUS_ONE_COPY.search}
        placeholderTextColor={theme.colors.subtext}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={PLUS_ONE_COPY.search}
        style={styles.input}
      />
      {searching && <Spinner label={PLUS_ONE_COPY.search} />}
      {!searching && query.trim().length >= 2 && rows.length === 0 && <Text style={styles.note}>{PLUS_ONE_COPY.noResults}</Text>}
      {rows.map(p => (
        <Pressable
          key={p.id}
          testID={`player-pick-${p.id}`}
          disabled={busy}
          onPress={() => onPick(p)}
          accessibilityRole="button"
          accessibilityLabel={`${PLUS_ONE_COPY.addPlayer} ${displayName(p)}`}
          style={styles.row}
        >
          <ProfileAvatar uri={p.avatar_url} border={null} size={32} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.name}>{displayName(p)}</Text>
            {p.username ? <Text style={styles.note}>{`@${p.username}${p.friend ? ` · ${PLUS_ONE_COPY.friends}` : ''}`}</Text> : null}
          </View>
          <Text style={styles.add}>{PLUS_ONE_COPY.addPlayer}</Text>
        </Pressable>
      ))}
      <Text style={styles.note}>{PLUS_ONE_COPY.onVteamNote}</Text>
    </View>
  )
}

function displayName(p: PickerPlayer): string {
  return [p.first_name, p.last_name].filter(Boolean).join(' ') || p.username || 'Player'
}

const styles = StyleSheet.create({
  heading: { fontSize: theme.font.size.sm, fontWeight: theme.font.weight.semibold, color: theme.colors.subtext },
  input: { minHeight: 44, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 12, fontSize: theme.font.size.base, color: theme.colors.text, backgroundColor: theme.colors.background },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 48 },
  name: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text },
  note: { fontSize: theme.font.size.smd, color: theme.colors.subtext },
  add: { fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.primaryText },
})
