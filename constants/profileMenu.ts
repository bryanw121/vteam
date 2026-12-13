import { ADS_LAUNCHED } from './ads'
import type { SettingsSection } from '../utils/routes'
import type { MenuGroup } from '../types/profileMenu'

/**
 * The Profile tab's shortcuts, grouped by what people look for (Dec 13 2026): what you've done,
 * who you play with, how the app behaves, your account, then help. A row belongs to the group
 * that names its subject (Friends is about people, not your games).
 */
export const MENU_GROUPS: readonly MenuGroup[] = [
  {
    title: 'Your activity',
    rows: [
      { title: 'Games I played', icon: 'time-outline', tone: 'primary', section: 'history' },
      { title: 'Cheers', icon: 'star-outline', tone: 'hot', section: 'cheers' },
      { title: 'Badges', icon: 'ribbon-outline', tone: 'warning', section: 'badges' },
    ],
  },
  {
    title: 'People',
    rows: [
      { title: 'Friends', icon: 'people-outline', tone: 'cool', section: 'friends' },
      { title: 'Blocked people', icon: 'eye-off-outline', tone: 'cool', section: 'silenced' },
    ],
  },
  {
    title: 'App settings',
    rows: [
      { title: 'Notifications', icon: 'notifications-outline', tone: 'primary', section: 'notifications' },
      { title: 'Display', icon: 'contrast-outline', tone: 'primary', section: 'display' },
      { title: 'Hidden in feed', icon: 'funnel-outline', tone: 'primary', section: 'hidden' },
      { title: 'Experiments', icon: 'flask-outline', tone: 'primary', section: 'experimental' },
    ],
  },
  {
    title: 'Account',
    rows: [
      { title: 'Account settings', icon: 'settings-outline', tone: 'sub', section: 'account' },
      { title: 'Payments', icon: 'card-outline', tone: 'sub', section: 'payments' },
      ...(ADS_LAUNCHED ? [{ title: 'Go ad-free', icon: 'sparkles-outline', tone: 'warning', section: 'ad-free' } as const] : []),
      { title: 'Delete account', icon: 'trash-outline', tone: 'sub', section: 'delete-account' },
    ],
  },
  {
    title: 'Help',
    rows: [
      { title: 'Take the tour', icon: 'compass-outline', tone: 'sub', action: 'tour' },
      { title: 'Help & feedback', icon: 'chatbubble-ellipses-outline', tone: 'sub', section: 'feedback' },
      { title: 'Terms and Conditions', icon: 'document-text-outline', tone: 'sub', action: 'terms' },
      { title: 'Privacy Policy', icon: 'shield-checkmark-outline', tone: 'sub', action: 'privacy' },
    ],
  },
]

/** Only for accounts in app_admins. */
export const ADMIN_GROUP: MenuGroup = {
  title: 'Admin',
  rows: [{ title: 'Admin metrics', icon: 'stats-chart-outline', tone: 'sub', section: 'metrics' }],
}

/**
 * Every settings screen the Profile tab's menu opens. The desktop left rail leaves these
 * out while Profile is on screen, so the same link isn't shown twice (Dec 5 2026).
 */
export const PROFILE_MENU_SECTIONS: readonly SettingsSection[] = [...MENU_GROUPS, ADMIN_GROUP]
  .flatMap(g => g.rows)
  .flatMap(r => ('section' in r ? [r.section] : []))
