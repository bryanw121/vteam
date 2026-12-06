import { EVENT_TIME_ZONE } from './time'
import type { NotificationGroup, NotificationPrefType, ReminderLeadMinutes } from '../types'

/** User-facing labels for notification preferences (and optional inbox grouping). */
export const NOTIFICATION_TYPE_LABELS: Record<NotificationPrefType, string> = {
  event_announcement: 'Game announcements',
  cheers_received: 'Cheers',
  event_material_change: 'Game updates',
  waitlist_promoted: 'Waitlist',
  event_cancelled: 'Cancellations',
  badge_earned: 'Badge achievements',
  cohost_added: 'Co-host invites',
  cheers_reminder: 'Cheers reminders',
  user_mentioned: 'Mentions',
  join_request: 'Join requests',
  request_approved: 'Request approved',
  request_denied: 'Request denied',
  event_reminder: 'Game reminders',
  late_dropout: 'Late dropouts (hosts)',
  bring_item_uncovered: 'Gear still needed (hosts)',
  new_game: 'New game posted',
  club_poll: 'Club polls',
  tournament_updated: 'Tournament changes',
  friend_request: 'Friend requests',
  friend_accepted: 'Friend request accepted',
}

/**
 * Settings → Notifications (Layout A, Dec 5 2026): seven groups, one switch each, for the inbox
 * and push together. Before this the page had 20 types twice (inbox and push), about 45 switches.
 * Every type is in exactly one group or in ALWAYS_ON_TYPES (`__tests__/notificationGroups.test.ts`);
 * a new type joins a group here, not a new switch on the page.
 */
export const NOTIFICATION_GROUPS: readonly NotificationGroup[] = [
  {
    id: 'my_games', label: 'My games', subtitle: 'Reminders, changes, cancellations, waitlist',
    icon: 'calendar-outline', color: 'primaryText',
    types: ['event_reminder', 'event_material_change', 'event_cancelled', 'waitlist_promoted', 'event_announcement', 'request_approved', 'request_denied'],
  },
  {
    id: 'messages', label: 'Messages', subtitle: 'DMs and club chats · @mentions always',
    icon: 'chatbubble-outline', color: 'cool', types: [], pushKeys: ['chat_message'],
  },
  {
    id: 'new_games', label: 'New games', subtitle: "From my clubs and hosts I've played with",
    icon: 'add-circle-outline', color: 'success', types: ['new_game'],
  },
  {
    id: 'friends', label: 'Friends and cheers', subtitle: 'Friend requests, cheers',
    icon: 'people-outline', color: 'hot', types: ['friend_request', 'friend_accepted', 'cheers_received', 'cheers_reminder'],
  },
  {
    id: 'hosting', label: 'Games I host', subtitle: 'Join requests, late dropouts, gear needed',
    icon: 'flag-outline', color: 'warning', types: ['join_request', 'late_dropout', 'bring_item_uncovered', 'cohost_added'],
  },
  {
    id: 'clubs', label: 'Clubs and tournaments', subtitle: 'Polls, tournament changes',
    icon: 'trophy-outline', color: 'warm', types: ['club_poll', 'tournament_updated'],
  },
  { id: 'badges', label: 'Badges', icon: 'ribbon-outline', color: 'primaryText', types: ['badge_earned'] },
]

/** Types no group switches off (only "Fine-tune each one" does): someone @mentioning you. */
export const ALWAYS_ON_TYPES: readonly NotificationPrefType[] = ['user_mentioned']

/** "Change" on My games: the lead times `user_settings.reminder_leads` allows, latest first. */
export const REMINDER_LEAD_OPTIONS: readonly { minutes: ReminderLeadMinutes; label: string }[] = [
  { minutes: 1440, label: 'The day before' },
  { minutes: 120, label: '2 hours before' },
  { minutes: 60, label: '1 hour before' },
]

/** The column default (`reminder_leads`): the day before and 2 hours before. */
export const DEFAULT_REMINDER_LEADS: readonly ReminderLeadMinutes[] = [1440, 120]

/** The legacy single column's default (`reminder_lead_minutes`), which older builds still read. */
export const DEFAULT_REMINDER_LEAD_MINUTES: ReminderLeadMinutes = 120

/** Reminder times are written in the club's time zone (matches `event_reminder_text` in the database). */
export const REMINDER_TIME_ZONE = EVENT_TIME_ZONE
