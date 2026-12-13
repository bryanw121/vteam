import { ADMIN_GROUP, MENU_GROUPS } from '../constants/profileMenu'

// Dec 13 2026: Friends sat under "Your games" and Delete account was two taps deep. Each row
// is in exactly one group, and the rows people hunt for stay one tap from Profile.
describe('Profile menu groups', () => {
  const groups = [...MENU_GROUPS, ADMIN_GROUP]
  const sections = groups.flatMap(g => g.rows.flatMap(r => ('section' in r ? [r.section] : [])))

  it('opens each settings screen from one row only', () => {
    expect(sections.filter((s, i) => sections.indexOf(s) !== i)).toEqual([])
  })

  it('keeps group titles unique and every group non-empty', () => {
    const titles = groups.map(g => g.title)
    expect(new Set(titles).size).toBe(titles.length)
    for (const g of groups) expect([g.title, g.rows.length > 0]).toEqual([g.title, true])
  })

  it('puts each row in the group that names its subject', () => {
    const groupOf = (section: string) => MENU_GROUPS.find(g => g.rows.some(r => 'section' in r && r.section === section))?.title
    expect(groupOf('friends')).toBe('People')
    expect(groupOf('silenced')).toBe('People')
    expect(groupOf('delete-account')).toBe('Account')
    expect(groupOf('payments')).toBe('Account')
    expect(groupOf('notifications')).toBe('App settings')
    expect(groupOf('history')).toBe('Your activity')
  })
})
