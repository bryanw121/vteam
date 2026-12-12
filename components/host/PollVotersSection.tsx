import React from 'react'
import { Switch, View } from 'react-native'
import { Text } from '../ui/Text'
import { AttendeeStack } from '../eventCard/AttendeeStack'
import { shared, theme } from '../../constants'
import { POLL_GAME_COPY } from '../../constants/copy'
import type { HostPollVotersSectionProps } from '../../types'

const SHOWN = 3

/**
 * Host form opened from a club time poll (#673): the members who picked this time hear the moment
 * the game is posted. On by default; off leaves them to the usual new game alert.
 */
export function PollVotersSection({ label, voters, value, onChange }: HostPollVotersSectionProps) {
  if (voters.length === 0) return null
  return (
    <View style={shared.hostFieldCard} testID="host-poll-voters">
      <View style={shared.hostSwitchRow}>
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <Text style={shared.hostFieldLabel}>{POLL_GAME_COPY.tell(voters.length, label)}</Text>
          <AttendeeStack previews={voters.slice(0, SHOWN)} overflow={Math.max(0, voters.length - SHOWN)} variant="row" />
          <Text style={shared.caption}>{value ? POLL_GAME_COPY.tellOn : POLL_GAME_COPY.tellOff}</Text>
        </View>
        <Switch
          testID="host-poll-voters-switch"
          value={value}
          onValueChange={onChange}
          accessibilityLabel={POLL_GAME_COPY.tell(voters.length, label)}
          trackColor={{ false: theme.colors.border, true: theme.colors.primary + '80' }}
          thumbColor={value ? theme.colors.primary : theme.colors.subtext}
        />
      </View>
    </View>
  )
}
