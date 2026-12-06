import { Platform } from 'react-native'
import { supabase } from '../lib/supabase'
import { getSessionUser } from '../lib/sessionUser'
import { pushDeepLink } from './pushLinks'
import { track } from '../lib/analytics'
import { ANALYTICS_EVENTS } from '../constants/analytics'
import type { NotificationResponse } from 'expo-notifications'
import type * as ExpoNotifications from 'expo-notifications'
import Constants from 'expo-constants'
import type { PushData, WebPushState } from '../types'

export { pushDeepLink }

/** The EAS project id from app.json (`extra.eas.projectId`), or from the build's EAS config. */
export function easProjectId(): string | null {
  const id = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId
    ?? (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId
  return typeof id === 'string' && id.length > 0 ? id : null
}

/** Pushes already opened in this app session (the launch push is reported again on resubscribe). */
const openedPushes = new Set<string>()

/**
 * Calls `open(path)` when someone taps a push: once for the push that launched
 * the app (cold start), then for every later tap. Returns an unsubscribe.
 * Web has its own version (pushNotifications.web.ts). `load` is for tests.
 */
export function subscribeToPushTaps(
  open: (path: string) => void,
  load: () => Promise<Pick<typeof ExpoNotifications, 'addNotificationResponseReceivedListener' | 'getLastNotificationResponseAsync'>> = () => import('expo-notifications'),
): () => void {
  if (Platform.OS === 'web') return () => {}
  let cancelled = false
  let remove: (() => void) | null = null
  const handle = (response: NotificationResponse | null | undefined) => {
    if (!response || cancelled) return
    // The launch response is also delivered to the listener on some platforms,
    // and stays "last" for the whole session: open each push once.
    const id = response.notification.request.identifier
    if (openedPushes.has(id)) return
    openedPushes.add(id)
    const data = response.notification.request.content.data as PushData | undefined
    if (data?.notification_type === 'new_game') track(ANALYTICS_EVENTS.gameAlertOpened, { source: 'unknown', via: 'push' })
    const path = pushDeepLink(data)
    if (path) open(path)
  }
  void load()
    .then(async Notifications => {
      if (cancelled) return
      const sub = Notifications.addNotificationResponseReceivedListener(handle)
      remove = () => sub.remove()
      handle(await Notifications.getLastNotificationResponseAsync())
    })
    .catch(() => { /* push unavailable (e.g. Expo Go): nothing to route */ })
  return () => {
    cancelled = true
    remove?.()
  }
}

/** Test-only. */
export function __resetOpenedPushes(): void {
  openedPushes.clear()
}

function showForegroundNotifications(Notifications: typeof ExpoNotifications): void {
  // How notifications are shown while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  })
}

/** Saves this phone's Expo push token for the signed-in player. Needs permission already granted. */
async function saveNativeToken(Notifications: typeof ExpoNotifications): Promise<boolean> {
  // A store build needs the EAS project id (`eas init` puts it in app.json); without it there is
  // no push token to save, so don't ask the push service and fail (#491).
  const projectId = easProjectId()
  if (!projectId) return false
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data
  const user = await getSessionUser()
  if (!user) return false
  const { error } = await supabase
    .from('push_tokens')
    .upsert({
      user_id: user.id,
      token,
      platform: Platform.OS as 'ios' | 'android',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'token' })
  return !error
}

/**
 * Re-saves this phone's push token on sign-in when notifications are already allowed.
 * It never asks: the first-open sheet (PushAskSheet) asks, from a tap (Dec 6 2026).
 * On web or a simulator, this is a no-op.
 */
export async function registerPushToken(): Promise<void> {
  if (Platform.OS === 'web') return
  try {
    const Device = await import('expo-device')
    if (!Device.default.isDevice) return // Simulators can't receive push notifications
    const Notifications = await import('expo-notifications')
    showForegroundNotifications(Notifications)
    const { status } = await Notifications.getPermissionsAsync()
    if (status !== 'granted') return
    await saveNativeToken(Notifications)
  } catch {
    // Non-critical: push notifications are best-effort
  }
}

/** Where push stands on this phone: the same states as web push. */
export async function getPushState(): Promise<WebPushState> {
  if (Platform.OS === 'web') return 'unsupported'
  try {
    const Device = await import('expo-device')
    if (!Device.default.isDevice || !easProjectId()) return 'unsupported'
    const Notifications = await import('expo-notifications')
    const perm = await Notifications.getPermissionsAsync()
    if (perm.status === 'granted') return 'on'
    if (perm.status === 'denied' && !perm.canAskAgain) return 'blocked'
    return 'ask'
  } catch {
    return 'unsupported'
  }
}

/** Asks the phone for permission (call only from a tap) and saves the token. Returns the state afterwards. */
export async function enablePush(): Promise<WebPushState> {
  if (Platform.OS === 'web') return 'unsupported'
  try {
    const Notifications = await import('expo-notifications')
    showForegroundNotifications(Notifications)
    const { status } = await Notifications.requestPermissionsAsync()
    if (status !== 'granted') return 'blocked'
    await saveNativeToken(Notifications)
    return 'on'
  } catch {
    return 'unsupported'
  }
}

/** Web push lives in pushNotifications.web.ts (#189); the native apps use Expo push above. */
export async function getWebPushState(): Promise<WebPushState> {
  return 'unsupported'
}

export async function enableWebPush(): Promise<WebPushState> {
  return 'unsupported'
}

export async function disableWebPush(): Promise<void> {}

export async function forgetWebPushToken(): Promise<void> {}
