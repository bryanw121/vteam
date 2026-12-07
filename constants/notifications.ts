import { EVENT_TIME_ZONE } from './time'
import type { NotificationPrefType, NotificationType, ReminderLeadMinutes } from '../types'
import type { IconName, Tone } from '../types/profileMenu'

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
  event_discussion: 'Game discussions',
  friend_request: 'Friend requests',
  friend_accepted: 'Friend request accepted',
}

/** The column default (`reminder_leads`): the day before and 2 hours before. */
export const DEFAULT_REMINDER_LEADS: readonly ReminderLeadMinutes[] = [1440, 120]

/** The legacy single column's default (`reminder_lead_minutes`), which older builds still read. */
export const DEFAULT_REMINDER_LEAD_MINUTES: ReminderLeadMinutes = 120

/** Reminder times are written in the club's time zone (matches `event_reminder_text` in the database). */
export const REMINDER_TIME_ZONE = EVENT_TIME_ZONE

/**
 * The icon tile on each inbox row (#443): one per type, in the Profile menu's tones (cheers hot,
 * badges and things to sort out warning, reminders and good news cool, the rest primary). Typed
 * over every NotificationType, so a new type doesn't build without one.
 */
export const NOTIFICATION_ICONS: Record<NotificationType, { icon: IconName; tone: Tone }> = {
  event_announcement: { icon: 'megaphone-outline', tone: 'primary' },
  cheers_received: { icon: 'star-outline', tone: 'hot' },
  event_material_change: { icon: 'create-outline', tone: 'primary' },
  waitlist_promoted: { icon: 'arrow-up-circle-outline', tone: 'cool' },
  event_cancelled: { icon: 'close-circle-outline', tone: 'warning' },
  badge_earned: { icon: 'ribbon-outline', tone: 'warning' },
  cohost_added: { icon: 'people-outline', tone: 'primary' },
  cheers_reminder: { icon: 'star-outline', tone: 'hot' },
  user_mentioned: { icon: 'at-outline', tone: 'primary' },
  join_request: { icon: 'person-add-outline', tone: 'primary' },
  request_approved: { icon: 'checkmark-circle-outline', tone: 'cool' },
  request_denied: { icon: 'close-circle-outline', tone: 'sub' },
  friend_request: { icon: 'person-add-outline', tone: 'cool' },
  friend_accepted: { icon: 'people-outline', tone: 'cool' },
  event_reminder: { icon: 'alarm-outline', tone: 'cool' },
  late_dropout: { icon: 'log-out-outline', tone: 'warning' },
  bring_item_uncovered: { icon: 'basket-outline', tone: 'warning' },
  new_game: { icon: 'add-circle-outline', tone: 'primary' },
  club_poll: { icon: 'stats-chart-outline', tone: 'primary' },
  tournament_updated: { icon: 'trophy-outline', tone: 'primary' },
  event_discussion: { icon: 'chatbubbles-outline', tone: 'primary' },
  tournament_team_invite: { icon: 'mail-outline', tone: 'primary' },
  tournament_join_request: { icon: 'person-add-outline', tone: 'primary' },
  tournament_join_accepted: { icon: 'checkmark-circle-outline', tone: 'cool' },
  tournament_join_declined: { icon: 'close-circle-outline', tone: 'sub' },
  tournament_free_agent_assigned: { icon: 'shuffle-outline', tone: 'cool' },
  tournament_mention: { icon: 'at-outline', tone: 'primary' },
  chat_mention: { icon: 'at-outline', tone: 'primary' },
  report_resolved: { icon: 'shield-checkmark-outline', tone: 'sub' },
  moderation_warning: { icon: 'warning-outline', tone: 'warning' },
  payment_hold: { icon: 'time-outline', tone: 'warning' },
  refund_request: { icon: 'cash-outline', tone: 'warning' },
  refund_resolved: { icon: 'cash-outline', tone: 'cool' },
  added_to_game: { icon: 'person-add-outline', tone: 'cool' },
  removed_from_game: { icon: 'person-remove-outline', tone: 'warning' },
  teammate_left: { icon: 'log-out-outline', tone: 'warning' },
  team_spots_open: { icon: 'people-outline', tone: 'cool' },
  credit_expiring: { icon: 'hourglass-outline', tone: 'warning' },
  credit_expired: { icon: 'hourglass-outline', tone: 'sub' },
}

/** A row whose type isn't in the map (an older or newer server): a plain bell. */
export const NOTIFICATION_ICON_FALLBACK: { icon: IconName; tone: Tone } = { icon: 'notifications-outline', tone: 'primary' }
