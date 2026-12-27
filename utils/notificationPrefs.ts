import { NOTIFICATION_PREF_TYPES, type NotificationGroup, type NotificationPrefs, type NotificationPrefType, type NotificationType } from '../types'

/**
 * Types added to a Settings group after players had already set it (Dec 6 2026). "On" is stored as
 * a missing key, so a new type would read as on for someone who had switched its group off; until
 * it has its own key, it follows an older type in the same group. The migration that adds a type
 * copies the same choice into `user_settings` for the server and push. `__tests__/notificationGroups.test.ts`
 * fails on a type that joins a group without an entry here.
 */
export const PREF_FOLLOWS: Partial<Record<NotificationType, NotificationType>> = {
  // #673: games from polls you voted in, and your polls closing, follow Club polls.
  poll_game: 'club_poll',
  club_poll_closed: 'club_poll',
  event_discussion: 'event_announcement',
  // #800: players running late follow Late dropouts (the same Games I host switch).
  running_late: 'late_dropout',
}

/** Merged view: explicit false in stored prefs turns a type off; missing keys count as enabled (or follow `PREF_FOLLOWS`). */
export function isNotificationTypeEnabled(
  prefs: NotificationPrefs | null | undefined,
  channel: keyof NotificationPrefs,
  type: NotificationType,
): boolean {
  const v = prefs?.[channel]?.[type]
  if (v === false) return false
  if (v === undefined && PREF_FOLLOWS[type]) return isNotificationTypeEnabled(prefs, channel, PREF_FOLLOWS[type]!)
  return true
}

export function defaultNotificationPrefs(): NotificationPrefs {
  return { in_app: {}, push: {} }
}

/** Deep-merge so missing types stay omitted (server treats as true). */
export function patchNotificationPrefs(
  current: NotificationPrefs | null | undefined,
  channel: keyof NotificationPrefs,
  type: NotificationType,
  enabled: boolean,
): NotificationPrefs {
  const base: NotificationPrefs = {
    in_app: { ...current?.in_app },
    push: { ...current?.push },
  }
  const slice = { ...base[channel] }
  if (enabled && PREF_FOLLOWS[type]) {
    // A missing key would follow its older type again, so "on" is written out.
    slice[type] = true
  } else if (enabled) {
    delete slice[type]
  } else {
    slice[type] = false
  }
  return { ...base, [channel]: slice }
}

/** All types with resolved enabled flag for settings UI. */
export function listNotificationPrefsResolved(prefs: NotificationPrefs | null | undefined): {
  type: NotificationPrefType
  in_app: boolean
  push: boolean
}[] {
  return NOTIFICATION_PREF_TYPES.map(type => ({
    type,
    in_app: isNotificationTypeEnabled(prefs, 'in_app', type),
    push: isNotificationTypeEnabled(prefs, 'push', type),
  }))
}

/** The push switch (`push.all`): off means nothing is pushed; the inbox keeps everything. */
export function isPushOn(prefs: NotificationPrefs | null | undefined): boolean {
  return prefs?.push?.all !== false
}

export function patchPushOn(current: NotificationPrefs | null | undefined, on: boolean): NotificationPrefs {
  const push = { ...current?.push }
  if (on) delete push.all
  else push.all = false
  return { in_app: { ...current?.in_app }, push }
}

/**
 * A group's switch is on while anything in it still reaches you: a type in the inbox or
 * as a push, or (Messages) its chat pushes. Off only when all of it is off.
 */
export function isGroupOn(prefs: NotificationPrefs | null | undefined, group: NotificationGroup): boolean {
  if (group.types.some(t => isNotificationTypeEnabled(prefs, 'in_app', t) || isNotificationTypeEnabled(prefs, 'push', t))) return true
  return (group.pushKeys ?? []).some(k => prefs?.push?.[k] !== false)
}

/** Switch a whole group: every type in the inbox and as a push, and its push-only keys. */
export function patchGroup(current: NotificationPrefs | null | undefined, group: NotificationGroup, on: boolean): NotificationPrefs {
  let next: NotificationPrefs = { in_app: { ...current?.in_app }, push: { ...current?.push } }
  for (const type of group.types) {
    next = patchNotificationPrefs(next, 'in_app', type, on)
    next = patchNotificationPrefs(next, 'push', type, on)
  }
  for (const key of group.pushKeys ?? []) {
    const push = { ...next.push }
    if (on) delete push[key]
    else push[key] = false
    next = { ...next, push }
  }
  return next
}
