import React from 'react'
import { View } from 'react-native'
import { Text } from '../ui/Text'
import { AttendeeStack } from '../eventCard/AttendeeStack'
import { NotificationSettingRow } from '../profile/NotificationSettingRow'
import { shared, theme } from '../../constants'
import { POLL_GAME_COPY } from '../../constants/copy'
import type { HostPollVotersSectionProps } from '../../types'

const SHOWN = 5

/**
 * A game made from a club time poll (#673): "Tell the N who picked <time>", on by default, with
 * the voters' faces. The switch is the app's switch row (NotificationSettingRow: on the web the
 * whole row toggles, 44 pt+). Display only: the screen reads the voters and saves the choice.
 */
export function PollVotersSection({ voters, optionLabel, enabled, onToggle }: HostPollVotersSectionProps) {
  if (voters.length === 0) return null
  return (
    <View style={shared.hostFieldCard} testID="host-poll-voters">
      <Text style={shared.hostFieldLabel}>{POLL_GAME_COPY.kicker}</Text>
      <NotificationSettingRow
        label={POLL_GAME_COPY.tell(voters.length, optionLabel)}
        subtitle={POLL_GAME_COPY.tellHint}
        value={enabled}
        onValueChange={onToggle}
        testID="host-poll-voters-switch"
      />
      <View style={{ marginTop: theme.spacing.xs }}>
        <AttendeeStack previews={voters.slice(0, SHOWN)} overflow={Math.max(0, voters.length - SHOWN)} variant="row" />
      </View>
    </View>
  )
}
