import React, { useMemo, useRef, useState } from 'react'
import { Platform, Pressable, ScrollView, View } from 'react-native'
import { Text } from '../../../../components/ui/Text'
import { RefreshControl } from '../../../../components/RefreshControl'
import { useMyProfile } from '../../../../hooks/useMyProfile'
import { useNeedsConnection } from '../../../../hooks/useNeedsConnection'
import { NeedsConnectionNote } from '../../../../components/ui/NeedsConnectionNote'
import { useUserSettings } from '../../../../hooks/useUserSettings'
import { ScreenState } from '../../../../components/ui'
import { shared, theme } from '../../../../constants'
import { NOTIFICATION_TYPE_LABELS } from '../../../../constants/notifications'
import {
  isPushOn,
  listNotificationPrefsResolved,
  patchGroup,
  patchNotificationPrefs,
  patchPushOn,
} from '../../../../utils/notificationPrefs'
import { reminderLeadsOf } from '../../../../utils/reminders'
import type { NotificationGroup, NotificationPrefs, NotificationType } from '../../../../types'
import { PhonePushCard } from '../../../../components/settings/PhonePushCard'
import { usePushState } from '../../../../hooks/usePushState'
import { openPhoneSettings, phoneSettingsAction } from '../../../../lib/phoneSettings'
import { NotificationSettingRow as Row } from '../../../../components/profile/NotificationSettingRow'
import { GameAlertsCard } from '../../../../components/profile/GameAlertsCard'
import { WebPushCard } from '../../../../components/settings/WebPushCard'
import { notificationStyles } from '../../../../components/settings/notificationStyles'
import { GameAlertsSheet, NotificationGroupRows, ReminderLeadsSheet } from '../../../../components/settings/NotificationGroupRows'
import { enablePush } from '../../../../utils/pushAskPlatform'
import { PUSH_ASK_COPY } from '../../../../constants/pushAskCopy'
import { toast } from '../../../../lib/toast'

/** Mounted with its sheet, so opening it reads the settings again when they are stale. */
function GameAlerts() {
  const { gameAlerts, setGameAlerts } = useUserSettings()
  return <GameAlertsCard gameAlerts={gameAlerts} setGameAlerts={setGameAlerts} />
}

/**
 * Settings → Notifications (Layout A, Dec 5 2026): the push switch, seven groups with one switch
 * each (inbox and push together), and "Fine-tune each one" for the per-type lists. It had grown to
 * 20 types twice, about 45 switches, one card per feature; `__tests__/notificationGroups.test.ts`
 * keeps new types in a group instead of on the page.
 */
export default function NotificationSettingsScreen() {
  const me = useMyProfile()
  const { settings, setReminderLeads } = useUserSettings()
  const offline = useNeedsConnection()
  const phonePush = usePushState()
  const [saveFailed, setSaveFailed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [fineTune, setFineTune] = useState(false)
  const [sheet, setSheet] = useState<'reminders' | 'game-alerts' | null>(null)

  const raw = me.profile?.notification_prefs
  const prefs = useMemo<NotificationPrefs>(() => ({ in_app: { ...raw?.in_app }, push: { ...raw?.push } }), [raw])
  const leads = reminderLeadsOf(settings?.reminder_leads)

  // Optimistic: the cached profile updates at once and rolls back if the write fails.
  // Each change sends the whole prefs object, and `updateProfile` queues a call made
  // while a save is in flight, so the latest change wins. Only the latest outcome is shown.
  const saveSeq = useRef(0)
  async function save(next: NotificationPrefs) {
    const seq = ++saveSeq.current
    setSaveFailed(false)
    const saved = await me.updateProfile({ notification_prefs: next })
    if (seq === saveSeq.current) setSaveFailed(!saved)
  }
  const toggle = (channel: keyof NotificationPrefs, type: NotificationType, on: boolean) => void save(patchNotificationPrefs(prefs, channel, type, on))
  const setGroup = (group: NotificationGroup, on: boolean) => void save(patchGroup(prefs, group, on))

  // Turning push on asks the phone too (Dec 7 2026: the first-open sheet was the only thing that
  // ever asked iOS, so a phone it skipped had no way to get push; the switch only saved prefs).
  async function setPushOn(on: boolean) {
    void save(patchPushOn(prefs, on))
    if (!on) return
    const result = await enablePush()
    if (result === 'blocked') toast.show({ message: PUSH_ASK_COPY.blocked, variant: 'info', action: phoneSettingsAction() })
    phonePush.refresh()
  }

  async function handleRefresh() {
    setRefreshing(true)
    try {
      await me.refetch({ force: true })
    } finally {
      setRefreshing(false)
    }
  }

  const rows = listNotificationPrefsResolved(prefs)

  return (
    <View style={shared.screen}>
      <ScrollView
        contentContainerStyle={shared.scrollContentSubpage}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={theme.colors.primary} />
        }
      >
        <ScreenState
          loading={me.isLoading}
          ready={!!me.profile}
          error={me.error ? 'Could not load notification settings. Please try again.' : null}
          onRetry={() => void me.refetch({ force: true })}
        >
          <>
            {saveFailed ? <Text style={shared.errorText}>Could not save settings. Please try again.</Text> : null}
            <NeedsConnectionNote />
            {Platform.OS === 'web' ? (
              // Web push (#189): this browser's push, the web's push switch.
              <WebPushCard />
            ) : (
              <PhonePushCard
                wanted={isPushOn(prefs)}
                phone={phonePush.state}
                disabled={offline}
                onChange={v => void setPushOn(v)}
                onOpenSettings={openPhoneSettings}
              />
            )}

            <Text style={notificationStyles.settingCaption} role="heading">Tell me about</Text>
            <NotificationGroupRows
              prefs={prefs}
              leads={leads}
              onGroup={setGroup}
              onOpenReminders={() => setSheet('reminders')}
              onOpenGameAlerts={() => setSheet('game-alerts')}
            />

            <Pressable
              onPress={() => setFineTune(v => !v)}
              role="button"
              aria-expanded={fineTune}
              testID="notification-fine-tune"
              style={[notificationStyles.settingLinkTap, { alignSelf: 'center', marginTop: theme.spacing.sm }]}
            >
              <Text style={notificationStyles.settingLink}>{fineTune ? 'Hide the list' : 'Fine-tune each one ›'}</Text>
            </Pressable>

            {fineTune ? (
              <>
                <Text style={notificationStyles.settingCaption} role="heading">In your inbox</Text>
                <View style={shared.card}>
                  {rows.map(({ type, in_app }) => (
                    <Row key={`in_app_${type}`} label={NOTIFICATION_TYPE_LABELS[type]} value={in_app} disabled={offline} onValueChange={v => toggle('in_app', type, v)} />
                  ))}
                </View>
                <Text style={notificationStyles.settingCaption} role="heading">As a push</Text>
                <View style={shared.card}>
                  {rows.map(({ type, push }) => (
                    <Row key={`push_${type}`} label={NOTIFICATION_TYPE_LABELS[type]} value={push} disabled={offline} onValueChange={v => toggle('push', type, v)} />
                  ))}
                </View>
              </>
            ) : null}
          </>
        </ScreenState>
      </ScrollView>
      <ReminderLeadsSheet
        visible={sheet === 'reminders'}
        onDismiss={() => setSheet(null)}
        leads={leads}
        onChange={next => void setReminderLeads(next)}
      />
      <GameAlertsSheet visible={sheet === 'game-alerts'} onDismiss={() => setSheet(null)}>
        <GameAlerts />
      </GameAlertsSheet>
    </View>
  )
}
