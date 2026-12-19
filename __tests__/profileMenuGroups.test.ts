import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { ADMIN_GROUP, MENU_GROUPS, PROFILE_MENU_SECTIONS } from '../constants/profileMenu'

// Dec 13 2026: Friends sat under "Your games" and Delete account was two taps deep. Each row
// is in exactly one group, and the rows people hunt for stay one tap from Profile.
// Later that day Delete account showed twice (a Profile row and a card inside Account settings):
// a screen the Profile menu opens is never linked again from another settings screen.
describe('Profile menu groups', () => {
  const groups = [...MENU_GROUPS, ADMIN_GROUP]
  const sections = groups.flatMap(g => g.rows.flatMap(r => ('section' in r ? [r.section] : [])))

  it('opens each settings screen from one row only', () => {
    expect(sections.filter((s, i) => sections.indexOf(s) !== i)).toEqual([])
  })

  it('keeps row titles unique', () => {
    const titles = groups.flatMap(g => g.rows.map(r => r.title))
    expect(titles.filter((t, i) => titles.indexOf(t) !== i)).toEqual([])
  })

  it('does not link a Profile menu screen again from inside another settings screen', () => {
    const dir = join(__dirname, '..', 'app', '(app)', '(tabs)', 'settings')
    const files = readdirSync(dir, { recursive: true }).map(String).filter(f => /\.tsx?$/.test(f))
    const repeats = files.flatMap(f => {
      const src = readFileSync(join(dir, f), 'utf8')
      return [...src.matchAll(/routes\.settings\(\s*'([\w-]+)'/g)]
        .map(m => m[1])
        .filter(s => (PROFILE_MENU_SECTIONS as readonly string[]).includes(s))
        .map(s => `${f} links to ${s}`)
    })
    expect(repeats).toEqual([])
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
