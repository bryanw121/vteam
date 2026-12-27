import type { NotificationGroup, NotificationPrefType, ReminderLeadMinutes } from '../types'

// Only Settings → Notifications imports this: it stays out of the first-load scripts
// (useUserSettings, on every screen, imports constants/notifications).

/**
 * Settings → Notifications (Layout A, Dec 5 2026): seven groups, one switch each, for the inbox
 * and push together. Before this the page had 20 types twice (inbox and push), about 45 switches.
 * Every type is in exactly one group or in ALWAYS_ON_TYPES (`__tests__/notificationGroups.test.ts`);
 * a new type joins a group here, not a new switch on the page.
 */
export const NOTIFICATION_GROUPS: readonly NotificationGroup[] = [
  {
    id: 'my_games', label: 'My games', subtitle: 'Reminders, changes, game discussions, waitlist',
    icon: 'calendar-outline', color: 'primaryText',
    types: ['event_reminder', 'event_material_change', 'event_cancelled', 'waitlist_promoted', 'event_announcement', 'event_discussion', 'request_approved', 'request_denied'],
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
    icon: 'flag-outline', color: 'warning', types: ['join_request', 'late_dropout', 'running_late', 'bring_item_uncovered', 'cohost_added'],
  },
  {
    id: 'clubs', label: 'Clubs and tournaments', subtitle: 'Polls, tournament changes',
    icon: 'trophy-outline', color: 'warm', types: ['club_poll', 'poll_game', 'club_poll_closed', 'tournament_updated'],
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
