import React, { useEffect, useRef, useState } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import { usePathname } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from './ui/Text'
import { BottomSheet } from './ui/BottomSheet'
import { Button } from './Button'
import { shared, theme } from '../constants'
import { PUSH_ASK_COPY } from '../constants/pushAskCopy'
import { APP_STORE_URL } from '../constants/appStores'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import { track } from '../lib/analytics'
import { toast } from '../lib/toast'
import { phoneSettingsAction } from '../lib/phoneSettings'
import { openExternalUrl } from '../lib/openExternalUrl'
import { useSession } from '../contexts/session'
import { useTour } from '../contexts/tour'
import { markBannerSeenOnAccount, useUserSettings } from '../hooks/useUserSettings'
import { loadSeenBanners, markBannerSeenOnDevice } from '../utils/seenBanners'
import { enablePush, getPushState } from '../utils/pushAskPlatform'
import { PUSH_ASK_ID, pushAskKind } from '../utils/pushAsk'
import type { PushAskKind } from '../utils/pushAsk'

/** Lets the first screen settle (and the intro tour start, for new players) before the sheet. */
const SETTLE_MS = 2000

/** Local, not in constants/styles: the sheet loads in its own web chunk, and shared styles are in every first load. */
const styles = StyleSheet.create({
  pushAskBody: { alignItems: 'center', gap: theme.spacing.md, paddingBottom: theme.spacing.md },
  pushAskIcon: { width: 64, height: 64, borderRadius: theme.radius.lg, backgroundColor: theme.colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  pushAskReasons: { alignSelf: 'stretch', gap: theme.spacing.sm },
  pushAskReason: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  pushAskReasonIcon: { width: 36, height: 36, borderRadius: theme.radius.sm, backgroundColor: theme.colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  pushAskNotNow: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.md },
})

const REASON_ICONS = ['time-outline', 'checkmark-circle-outline', 'chatbubble-outline'] as const

/**
 * "Don't miss a game" (Dec 6 2026): the first time someone opens vteam with an account, ask
 * for notifications, from a tap. Before it, vteam only asked from a line on a game page, and
 * live had no push tokens at all. Shown once per account (seen_banners PUSH_ASK_ID); Not now
 * leaves the "Get a reminder?" line on game pages and Settings → Notifications.
 */
export function PushAskSheet() {
  const { userId } = useSession()
  const { settings, isLoading } = useUserSettings()
  const path = usePathname()
  const tour = useTour()
  const [kind, setKind] = useState<PushAskKind | null>(null)
  const [busy, setBusy] = useState(false)
  const decided = useRef(false)
  const seenOnAccount = !!settings?.seen_banners?.includes(PUSH_ASK_ID)

  useEffect(() => {
    if (!userId || isLoading || decided.current) return
    let live = true
    const timer = setTimeout(() => {
      void Promise.all([getPushState(), loadSeenBanners()]).then(([state, seen]) => {
        if (!live || decided.current) return
        const next = pushAskKind(state, {
          seen: seenOnAccount || seen.has(PUSH_ASK_ID),
          appStoreUrl: APP_STORE_URL,
          path,
          tourActive: tour.active,
        })
        if (!next) return
        decided.current = true
        setKind(next)
        track(ANALYTICS_EVENTS.pushAsk, { action: 'shown', kind: next, platform: Platform.OS })
      })
    }, SETTLE_MS)
    return () => { live = false; clearTimeout(timer) }
  }, [userId, isLoading, seenOnAccount, path, tour.active])

  const close = (action: 'dismiss' | 'enable' | 'get_app', extra?: Record<string, string>) => {
    track(ANALYTICS_EVENTS.pushAsk, { action, kind: kind ?? 'ask', platform: Platform.OS, ...extra })
    markBannerSeenOnDevice(PUSH_ASK_ID)
    if (userId) void markBannerSeenOnAccount(userId, PUSH_ASK_ID)
    setKind(null)
  }

  const turnOn = async () => {
    setBusy(true)
    try {
      const result = await enablePush()
      close('enable', { result })
      if (result === 'on') toast.show({ message: PUSH_ASK_COPY.on, variant: 'success' })
      else if (result === 'blocked') toast.show({ message: PUSH_ASK_COPY.blocked, variant: 'info', action: phoneSettingsAction() })
    } finally {
      setBusy(false)
    }
  }

  const getApp = () => {
    if (APP_STORE_URL) void openExternalUrl(APP_STORE_URL)
    close('get_app')
  }

  const app = kind === 'get-app'
  return (
    <BottomSheet visible={!!kind} onDismiss={() => close('dismiss')} title={app ? PUSH_ASK_COPY.appTitle : PUSH_ASK_COPY.title} maxWidth={440}>
      <View style={styles.pushAskBody} testID="push-ask-sheet">
        <View style={styles.pushAskIcon}>
          <Ionicons name={app ? 'download-outline' : 'notifications-outline'} size={32} color={theme.colors.primaryText} />
        </View>
        {app ? (
          <Text style={[shared.body, { textAlign: 'center' }]}>{PUSH_ASK_COPY.appBody}</Text>
        ) : (
          <View style={styles.pushAskReasons}>
            {PUSH_ASK_COPY.reasons.map((reason, i) => (
              <View key={reason} style={styles.pushAskReason}>
                <View style={styles.pushAskReasonIcon}>
                  <Ionicons name={REASON_ICONS[i]} size={20} color={theme.colors.primaryText} />
                </View>
                <Text style={shared.body}>{reason}</Text>
              </View>
            ))}
          </View>
        )}
        <Button
          label={app ? PUSH_ASK_COPY.getApp : PUSH_ASK_COPY.turnOn}
          onPress={app ? getApp : () => void turnOn()}
          loading={busy}
          fullWidth
          testID="push-ask-action"
        />
        <Pressable onPress={() => close('dismiss')} role="button" style={styles.pushAskNotNow} testID="push-ask-not-now">
          <Text style={shared.caption}>{PUSH_ASK_COPY.notNow}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  )
}

export default PushAskSheet
