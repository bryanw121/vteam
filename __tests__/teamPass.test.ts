import { readFileSync } from 'node:fs'
import { canEditTeam, isOpenSpot, spotsLeft, teamFits, teammateNames, teamSavingsCents } from '../utils/teamPass'
import { clampTeamSpots } from '../utils/teamPassSpots'

// Team passes (Dec 5 2026, flow B of "Paying for plus ones"): the pure rules the pass picker,
// the team card and the host form share. The server holds the same limits.
describe('team passes', () => {
  const pass = { spots: 6, price_cents: 6600 }

  it('a team pass needs every one of its spots free', () => {
    expect(teamFits(pass, null)).toBe(true)
    expect(teamFits(pass, 6)).toBe(true)
    expect(teamFits(pass, 5)).toBe(false)
    expect(spotsLeft(12, 10)).toBe(2)
    expect(spotsLeft(12, 14)).toBe(0)
    expect(spotsLeft(null, 3)).toBeNull()
  })

  it('shows what it saves over singles, never a negative saving', () => {
    expect(teamSavingsCents(pass, 1200)).toBe(600)
    expect(teamSavingsCents(pass, 1000)).toBe(0)
    expect(teamSavingsCents(pass, null)).toBe(0)
  })

  it('sends one name per teammate spot, in order, blanks kept and trimmed', () => {
    expect(teammateNames(['  Maya ', '', 'Sam'], 6)).toEqual(['Maya', '', 'Sam', '', ''])
    expect(teammateNames(['x'.repeat(60)], 2)).toEqual(['x'.repeat(40)])
  })

  it('names can change until the game starts, not after or once cancelled', () => {
    const now = Date.parse('2026-12-10T18:00:00Z')
    expect(canEditTeam('2026-12-10T19:00:00Z', now, false)).toBe(true)
    expect(canEditTeam('2026-12-10T17:00:00Z', now, false)).toBe(false)
    expect(canEditTeam('2026-12-10T19:00:00Z', now, true)).toBe(false)
  })

  it('keeps the host form in 2–24 spots', () => {
    expect(clampTeamSpots(1)).toBe(2)
    expect(clampTeamSpots(30)).toBe(24)
    expect(clampTeamSpots(Number.NaN)).toBe(6)
    expect(isOpenSpot('Open spot')).toBe(true)
    expect(isOpenSpot('Maya')).toBe(false)
  })

  it('the server allows the same sizes and names (join_with_team_pass, set_event_team_pass)', () => {
    const sql = readFileSync('supabase/migrations/20261205220000_team_pass.sql', 'utf8')
    expect(sql).toContain('check (spots between 2 and 24)')
    expect(sql).toContain("left(p_names[i], 40)")
    expect(sql).toContain("'Open spot'")
  })
})
