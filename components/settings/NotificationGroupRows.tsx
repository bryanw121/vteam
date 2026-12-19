import React from 'react'
import { Pressable, View } from 'react-native'
import { Text, useWrappingRow } from '../ui/Text'
import { BottomSheet } from '../ui'
import { NotificationSettingRow as Row } from '../profile/NotificationSettingRow'
import { GameAlertsCard } from '../profile/GameAlertsCard'
import { NeedsConnectionNote } from '../ui/NeedsConnectionNote'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { shared, theme } from '../../constants'
import { NOTIFICATION_GROUPS, REMINDER_LEAD_OPTIONS } from '../../constants/notificationGroups'
import { notificationStyles } from './notificationStyles'
import { isGroupOn } from '../../utils/notificationPrefs'
import { remindersSummary } from '../../utils/reminders'
import type { GameAlertsSheetProps, NotificationGroupRowsProps, NotificationSubLineProps, ReminderLeadsSheetProps } from '../../types'

/** The line under a group's switch: what it's set to, and Change. */
function SubLine({ text, onChange, testID, label }: NotificationSubLineProps) {
  // Change drops under the line when big text leaves no room beside it (#605).
  const wraps = useWrappingRow(110)
  return (
    <View style={[notificationStyles.settingSubLine, wraps.row]}>
      <Text style={[shared.captionStrong, wraps.words]}>{text}</Text>
      <Pressable onPress={onChange} role="button" aria-label={label} testID={testID} style={notificationStyles.settingLinkTap}>
        <Text style={notificationStyles.settingLink}>Change</Text>
      </Pressable>
    </View>
  )
}

/** Settings → Notifications (Layout A): the seven groups, one switch each, for the inbox and push together. */
export function NotificationGroupRows({ prefs, leads, onGroup, onOpenReminders, onOpenGameAlerts }: NotificationGroupRowsProps) {
  const offline = useNeedsConnection()
  return (
    <View style={[shared.card, { paddingVertical: theme.spacing.xs }]} testID="notification-groups">
      {NOTIFICATION_GROUPS.map((group, i) => {
        const on = isGroupOn(prefs, group)
        return (
          <View key={group.id}>
            {i > 0 ? <View style={notificationStyles.settingDivider} /> : null}
            <Row
              label={group.label}
              subtitle={group.subtitle}
              icon={group.icon}
              iconColor={theme.colors[group.color]}
              value={on}
              disabled={offline}
              onValueChange={v => onGroup(group, v)}
              testID={`notification-group-${group.id}`}
            />
            {group.id === 'my_games' && on ? (
              <SubLine text={remindersSummary(leads)} onChange={onOpenReminders} testID="reminders-change" label="Change game reminders" />
            ) : null}
            {group.id === 'new_games' && on ? (
              <SubLine text="Clubs, hosts and what kind of games" onChange={onOpenGameAlerts} testID="game-alerts-change" label="Change new game alerts" />
            ) : null}
          </View>
        )
      })}
    </View>
  )
}

/** "Change" on My games: which reminders come before a game you're going to. */
export function ReminderLeadsSheet({ visible, onDismiss, leads, onChange }: ReminderLeadsSheetProps) {
  const offline = useNeedsConnection()
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title="Game reminders">
      <View testID="reminder-sheet">
        <Text style={[shared.caption, { marginBottom: theme.spacing.sm }]}>Before games you're going to.</Text>
        <NeedsConnectionNote />
        {REMINDER_LEAD_OPTIONS.map(o => (
          <Row
            key={o.minutes}
            label={o.label}
            value={leads.includes(o.minutes)}
            disabled={offline}
            onValueChange={v => onChange(v ? [...leads, o.minutes] : leads.filter(m => m !== o.minutes))}
            testID={`reminder-lead-${o.minutes}`}
          />
        ))}
      </View>
    </BottomSheet>
  )
}

/** New games › Change: the clubs, hosts and "only when it's" card, in a sheet. */
export function GameAlertsSheet({ visible, onDismiss }: GameAlertsSheetProps) {
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title="New game alerts">
      <GameAlertsCard />
    </BottomSheet>
  )
}
