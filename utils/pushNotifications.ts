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
import { pushSetupReason, shouldNotePushSetup } from './pushSetupReason'
import { foregroundPushShows } from './pushForeground'
import { isConversationOpen } from '../hooks/useConversations'

export { pushDeepLink }

type PushStep = 'register' | 'state' | 'enable'

/** Records how a push step ended on this phone (`push_setup`), once per app run. */
function notePushSetup(step: PushStep, outcome: string, reason = ''): void {
  if (!shouldNotePushSetup(step, outcome, reason)) return
  track(ANALYTICS_EVENTS.pushSetup, { step, outcome, reason, platform: Platform.OS })
}

/**
 * Whether this is a real phone (simulators get no push). expo-device's members are named exports:
 * the iPhone build's `import('expo-device')` has no default export, and reading isDevice from it
 * threw there, so no phone ever asked for notifications or saved a token (Dec 8 2026;
 * `__tests__/pushIsDevice.test.ts`).
 */
async function isRealDevice(): Promise<boolean> {
  const Device = await import('expo-device')
  return Device.isDevice
}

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
      // At startup, not only after a token is saved: a phone whose setup failed still gets the rules.
      if ('setNotificationHandler' in Notifications) showForegroundNotifications(Notifications as typeof ExpoNotifications)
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
  // How notifications are shown while the app is open: a chat that is on screen shows no
  // banner (its messages are already in front of you, Dec 8 2026); everything else does.
  Notifications.setNotificationHandler({
    handleNotification: async notification => {
      const show = foregroundPushShows(notification.request.content.data as PushData | undefined, isConversationOpen)
      return {
        shouldShowAlert: show,
        shouldPlaySound: show,
        shouldSetBadge: false, // AppBadgeSync sets the number from what is unread
        shouldShowBanner: show,
        shouldShowList: show,
      }
    },
  })
}

/** Saves this phone's Expo push token for the signed-in player. Needs permission already granted. Returns why not, or 'saved'. */
async function saveNativeToken(Notifications: typeof ExpoNotifications): Promise<string> {
  // A store build needs the EAS project id (`eas init` puts it in app.json); without it there is
  // no push token to save, so don't ask the push service and fail (#491).
  const projectId = easProjectId()
  if (!projectId) return 'no_project_id'
  let token: string
  try {
    token = (await Notifications.getExpoPushTokenAsync({ projectId })).data
  } catch (e) {
    return `token_failed ${pushSetupReason(e)}`
  }
  const user = await getSessionUser()
  if (!user) return 'signed_out'
  const { error } = await supabase
    .from('push_tokens')
    .upsert({
      user_id: user.id,
      token,
      platform: Platform.OS as 'ios' | 'android',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'token' })
  return error ? `save_failed ${pushSetupReason(error)}` : 'saved'
}

/**
 * Re-saves this phone's push token on sign-in when notifications are already allowed.
 * It never asks: the first-open sheet (PushAskSheet) asks, from a tap (Dec 6 2026).
 * On web or a simulator, this is a no-op.
 */
export async function registerPushToken(): Promise<void> {
  if (Platform.OS === 'web') return
  try {
    if (!(await isRealDevice())) return // Simulators can't receive push notifications
    const Notifications = await import('expo-notifications')
    showForegroundNotifications(Notifications)
    const { status } = await Notifications.getPermissionsAsync()
    if (status !== 'granted') { notePushSetup('register', 'skipped', `permission_${status}`); return }
    const result = await saveNativeToken(Notifications)
    notePushSetup('register', result === 'saved' ? 'ok' : 'failed', result === 'saved' ? '' : result)
  } catch (e) {
    // Push is best-effort, but say why it stopped.
    notePushSetup('register', 'failed', pushSetupReason(e))
  }
}

/** Where push stands on this phone: the same states as web push. */
export async function getPushState(): Promise<WebPushState> {
  if (Platform.OS === 'web') return 'unsupported'
  try {
    if (!(await isRealDevice())) { notePushSetup('state', 'unsupported', 'not_device'); return 'unsupported' }
    if (!easProjectId()) { notePushSetup('state', 'unsupported', 'no_project_id'); return 'unsupported' }
    const Notifications = await import('expo-notifications')
    const perm = await Notifications.getPermissionsAsync()
    const state: WebPushState = perm.status === 'granted' ? 'on' : perm.status === 'denied' && !perm.canAskAgain ? 'blocked' : 'ask'
    notePushSetup('state', state, `permission_${perm.status}`)
    return state
  } catch (e) {
    notePushSetup('state', 'unsupported', pushSetupReason(e))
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
    if (status !== 'granted') { notePushSetup('enable', 'blocked', `permission_${status}`); return 'blocked' }
    const result = await saveNativeToken(Notifications)
    notePushSetup('enable', result === 'saved' ? 'ok' : 'failed', result === 'saved' ? '' : result)
    return 'on'
  } catch (e) {
    notePushSetup('enable', 'failed', pushSetupReason(e))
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

/**
 * On sign-out, this phone stops getting the account's pushes: its Expo token is deleted (Dec 8
 * 2026: only browsers did this, so a signed-out phone kept showing that account's messages).
 * Named for the web version, which `useSignOut` already calls.
 */
export async function forgetWebPushToken(): Promise<void> {
  try {
    const projectId = easProjectId()
    if (!projectId) return
    const Notifications = await import('expo-notifications')
    const { status } = await Notifications.getPermissionsAsync()
    if (status !== 'granted') return
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data
    await supabase.from('push_tokens').delete().eq('token', token)
    await Notifications.setBadgeCountAsync(0)
    await Notifications.dismissAllNotificationsAsync()
  } catch {
    // Signing out must not fail over this.
  }
}
