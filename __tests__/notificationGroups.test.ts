import { readFileSync } from 'fs'
import { join } from 'path'
import { ALWAYS_ON_TYPES, NOTIFICATION_GROUPS } from '../constants/notificationGroups'
import { NOTIFICATION_PREF_TYPES } from '../types'
import { isGroupOn, isPushOn, patchGroup, patchPushOn } from '../utils/notificationPrefs'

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
    expect(patchGroup(off, myGames, true)).toEqual({ in_app: {}, push: {} })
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
