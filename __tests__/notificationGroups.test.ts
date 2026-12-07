import { readFileSync } from 'fs'
import { join } from 'path'
import { ALWAYS_ON_TYPES, NOTIFICATION_GROUPS } from '../constants/notificationGroups'
import { NOTIFICATION_PREF_TYPES } from '../types'
import { PREF_FOLLOWS, isGroupOn, isNotificationTypeEnabled, isPushOn, patchGroup, patchNotificationPrefs, patchPushOn } from '../utils/notificationPrefs'
import type { NotificationPrefType } from '../types'

/**
 * Settings → Notifications (Layout A, Dec 5 2026). The page had grown to about 45 switches: every
 * new notification type added one inbox switch and one push switch. These keep it at seven groups.
 */
describe('notification groups', () => {
  it('every type is in exactly one group, or always on', () => {
    const placed = [...NOTIFICATION_GROUPS.flatMap(g => g.types), ...ALWAYS_ON_TYPES]
    expect([...placed].sort()).toEqual([...NOTIFICATION_PREF_TYPES].sort())
    expect(new Set(placed).size).toBe(placed.length)
  })

  // Dec 6 2026: game discussions joined My games, and anyone who had switched My games off would
  // have started getting them ("on" is a missing key). A type added to a group after Layout A
  // shipped follows an older type in it until it has its own key (PREF_FOLLOWS).
  it('a type added to a group later follows an older type in the same group', () => {
    const LAYOUT_A_TYPES: readonly string[] = ['event_announcement', 'cheers_received', 'event_material_change', 'waitlist_promoted', 'event_cancelled', 'badge_earned', 'cohost_added', 'cheers_reminder', 'user_mentioned', 'join_request', 'request_approved', 'request_denied', 'friend_request', 'friend_accepted', 'event_reminder', 'late_dropout', 'bring_item_uncovered', 'new_game', 'club_poll', 'tournament_updated']
    for (const group of NOTIFICATION_GROUPS) {
      for (const t of group.types.filter(t => !LAYOUT_A_TYPES.includes(t))) {
        const follows = PREF_FOLLOWS[t]
        expect(follows && group.types.includes(follows as NotificationPrefType) && LAYOUT_A_TYPES.includes(follows)).toBe(true)
      }
    }
  })

  it('a followed type copies the older choice until set, then keeps its own', () => {
    const off = { in_app: { event_announcement: false }, push: {} }
    expect(isNotificationTypeEnabled(off, 'in_app', 'event_discussion')).toBe(false)
    expect(isNotificationTypeEnabled(off, 'push', 'event_discussion')).toBe(true)
    const turnedOn = patchNotificationPrefs(off, 'in_app', 'event_discussion', true)
    expect(isNotificationTypeEnabled(turnedOn, 'in_app', 'event_discussion')).toBe(true)
    expect(isNotificationTypeEnabled(turnedOn, 'in_app', 'event_announcement')).toBe(false)
  })

  it('stays at seven groups', () => {
    expect(NOTIFICATION_GROUPS).toHaveLength(7)
  })

  it('the page draws groups, not one switch per type, until Fine-tune is opened', () => {
    const page = readFileSync(join(__dirname, '..', 'app', '(app)', '(tabs)', 'settings', 'notifications.tsx'), 'utf8')
    // The per-type lists render only inside the fine-tune branch.
    const beforeFineTune = page.slice(0, page.indexOf('{fineTune ? ('))
    expect(beforeFineTune).not.toMatch(/rows\.map|NOTIFICATION_PREF_TYPES\.map/)
  })

  it('a group switch covers the inbox and push for every type in it', () => {
    const myGames = NOTIFICATION_GROUPS.find(g => g.id === 'my_games')!
    const off = patchGroup(null, myGames, false)
    for (const t of myGames.types) {
      expect(off.in_app[t]).toBe(false)
      expect(off.push[t]).toBe(false)
    }
    expect(isGroupOn(off, myGames)).toBe(false)
    expect(patchGroup(off, myGames, true)).toEqual({ in_app: { event_discussion: true }, push: { event_discussion: true } })
  })

  it('a group stays on while any part of it still reaches you', () => {
    const friends = NOTIFICATION_GROUPS.find(g => g.id === 'friends')!
    const off = patchGroup(null, friends, false)
    expect(isGroupOn({ ...off, push: { ...off.push, cheers_received: true } }, friends)).toBe(true)
  })

  it('Messages switches chat pushes, which are not an inbox type', () => {
    const messages = NOTIFICATION_GROUPS.find(g => g.id === 'messages')!
    const off = patchGroup(null, messages, false)
    expect(off).toEqual({ in_app: {}, push: { chat_message: false } })
    expect(isGroupOn(off, messages)).toBe(false)
    expect(isGroupOn(null, messages)).toBe(true)
  })

  it('the push switch is push.all, which the push functions read', () => {
    expect(isPushOn(null)).toBe(true)
    const off = patchPushOn({ in_app: { badge_earned: false }, push: {} }, false)
    expect(off).toEqual({ in_app: { badge_earned: false }, push: { all: false } })
    expect(isPushOn(off)).toBe(false)
    expect(patchPushOn(off, true).push).toEqual({})
    const shared = readFileSync(join(__dirname, '..', 'supabase', 'functions', '_shared', 'notificationPush.ts'), 'utf8')
    expect(shared).toMatch(/PUSH_ALL = 'all'/)
    expect(shared).toMatch(/CHAT_MESSAGE = 'chat_message'/)
  })
})
