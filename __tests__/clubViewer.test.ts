import { clubViewer } from '../hooks/club/rules'
import type { ClubWithDetails } from '../types'

/** The club page's owner / member / alerts flags, moved out of the screen in refactor 4/12 with the same outputs. */
const member = (user_id: string, role: string, game_alerts: boolean | null = true) => ({ club_id: 'c1', user_id, role, joined_at: 'x', game_alerts, profiles: null })
const club = (...members: ReturnType<typeof member>[]) => ({ club_members: members }) as unknown as ClubWithDetails

describe('clubViewer', () => {
  it('owner is a member and an owner', () => {
    expect(clubViewer(club(member('u1', 'owner')), 'u1')).toEqual({ owner: true, member: true, alertsOn: true })
  })
  it('member is not an owner, and alerts follow their row', () => {
    expect(clubViewer(club(member('o', 'owner'), member('u1', 'member', false)), 'u1')).toEqual({ owner: false, member: true, alertsOn: false })
  })
  it('a missing alerts value reads as on', () => {
    expect(clubViewer(club(member('u1', 'member', null)), 'u1').alertsOn).toBe(true)
  })
  it('non-members, guests and no club read as neither, alerts on', () => {
    const c = club(member('o', 'owner'))
    expect(clubViewer(c, 'u9')).toEqual({ owner: false, member: false, alertsOn: true })
    expect(clubViewer(c, null)).toEqual({ owner: false, member: false, alertsOn: true })
    expect(clubViewer(null, 'u1')).toEqual({ owner: false, member: false, alertsOn: true })
  })
})
