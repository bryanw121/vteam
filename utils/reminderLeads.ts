import { DEFAULT_REMINDER_LEADS } from '../constants/notifications'
import type { ReminderLeadMinutes } from '../types'

// Kept apart from utils/reminders (the reminder text): useUserSettings, on every screen, needs only this.

/** Whether a stored value is one the settings column allows. */
export function isReminderLead(v: unknown): v is ReminderLeadMinutes {
  return v === 60 || v === 120 || v === 1440
}

/** The saved reminder list (`user_settings.reminder_leads`), latest first; a missing or bad value reads as the default. */
export function reminderLeadsOf(v: unknown): ReminderLeadMinutes[] {
  if (!Array.isArray(v)) return [...DEFAULT_REMINDER_LEADS]
  return [...new Set(v.filter(isReminderLead))].sort((a, b) => b - a)
}
