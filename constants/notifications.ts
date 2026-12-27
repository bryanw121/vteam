import { EVENT_TIME_ZONE } from './time'
import type { NotificationPrefType, ReminderLeadMinutes } from '../types'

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
  running_late: 'Players running late (hosts)',
  bring_item_uncovered: 'Gear still needed (hosts)',
  new_game: 'New game posted',
  club_poll: 'Club polls',
  poll_game: 'Games from polls you voted in',
  club_poll_closed: 'Your polls closing',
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

