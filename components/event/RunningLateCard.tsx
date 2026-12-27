import React from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Text } from '../ui/Text'
import { Chip } from '../ui'
import { shared } from '../../constants'
import { RUNNING_LATE_COPY } from '../../constants/copy'
import { LATE_MINUTES } from '../../hooks/event/rules'
import { hitV } from '../../utils/hitArea'
import type { RunningLateCardProps } from '../../types'

/**
 * "Running late?" on the game page (#800): 5 / 10 / 15 / 30 minutes as chips, one picked, and
 * "Sent to Maya · Undo" once said. Display only: the model comes from `useRunningLate`.
 */
export function RunningLateCard({ model }: RunningLateCardProps) {
  const { minutes, hostName, saving, choose, undo } = model
  return (
    <View style={shared.evCard} testID="running-late-card">
      <View>
        <Text style={shared.evCardTitle}>{RUNNING_LATE_COPY.title}</Text>
        <Text style={shared.evCardMeta}>{RUNNING_LATE_COPY.prompt(hostName)}</Text>
      </View>
      <View style={shared.runningLateChips} role="radiogroup" aria-label={RUNNING_LATE_COPY.title}>
        {LATE_MINUTES.map(m => (
          <Chip
            key={m}
            label={RUNNING_LATE_COPY.minutes(m)}
            role="radio"
            active={minutes === m}
            disabled={saving}
            onPress={() => choose(m)}
            testID={`running-late-${m}`}
          />
        ))}
      </View>
      {minutes !== null && (
        <View style={shared.runningLateSent}>
          <Text style={shared.evCardMeta}>{`${RUNNING_LATE_COPY.sent(hostName)} · `}</Text>
          <TouchableOpacity onPress={undo} disabled={saving} accessibilityRole="button" style={hitV(20)} testID="running-late-undo">
            <Text style={shared.runningLateUndo}>{RUNNING_LATE_COPY.undo}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  )
}
