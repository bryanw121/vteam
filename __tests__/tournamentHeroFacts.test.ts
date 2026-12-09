import { tournamentChip, tournamentFacts, tournamentStatusLabel, tournamentWhen } from '../utils/tournamentHero'
import { myTournamentResult } from '../lib/tournamentResults'
import { PODIUM_LABELS } from '../constants/tournamentCopy'
import type { Tournament, TournamentMatchRow } from '../types'

const base = {
  status: 'published', start_date: '2026-12-19T15:00:00Z', registration_deadline: '2026-12-16T23:00:00Z',
  max_teams: 8, price: 20, format: 'pool_bracket', skill_levels: ['bb'],
} as unknown as Tournament
const now = Date.parse('2026-12-08T18:00:00Z')

describe('tournament cover (#623)', () => {
  it('says sign-ups are open, then closed once the deadline passes', () => {
    expect(tournamentChip(base, now)).toBe('Tournament · Sign-ups open')
    expect(tournamentStatusLabel(base, Date.parse('2026-12-17T00:00:00Z'))).not.toBe('Sign-ups open')
  })
  it('never counts down: a deadline line while open, "Finished N days ago" once done', () => {
    expect(tournamentWhen(base, now).line).toMatch(/^Sign up by Wed, Dec 16/)
    const done = { ...base, status: 'completed' } as Tournament
    expect(tournamentWhen(done, Date.parse('2026-12-22T18:00:00Z')).line).toBe('Finished 3 days ago')
    expect(tournamentWhen({ ...base, status: 'in_progress' } as Tournament, now).line).toBeNull()
  })
  it('shows teams left, price, format and level; the champion first once there is one', () => {
    const facts = tournamentFacts(base, 5, null).map(f => f.label)
    expect(facts[0]).toBe('5/8 teams · 3 left')
    expect(facts).toContain('$20 entry')
    const done = tournamentFacts({ ...base, status: 'completed' } as Tournament, 8, 'Spikes')
    expect(done[0].label).toBe('Won by Spikes')
    expect(done[1].label).toBe('8 teams')
  })
})

describe('myTournamentResult', () => {
  const m = (id: string, a: string, b: string, winner: string | null, sets: [number, number][], extra: Partial<TournamentMatchRow> = {}) =>
    ({ id, team_a_id: a, team_b_id: b, winner_id: winner, stage: 'pool_play', pool_id: 'p1', round: 1, match_number: 1, scheduled_at: null,
      bracket_round_name: null, sets: sets.map(([x, y]) => ({ team_a_score: x, team_b_score: y })), ...extra }) as unknown as TournamentMatchRow
  it('adds up record, sets and points from either side, latest game first', () => {
    const matches = [
      m('g1', 'me', 'x', 'me', [[25, 20], [25, 18]], { scheduled_at: '2026-12-19T15:00:00Z' }),
      m('g2', 'y', 'me', 'y', [[25, 23], [20, 25], [15, 10]], { scheduled_at: '2026-12-19T16:00:00Z' }),
      m('g3', 'me', 'z', 'me', [[25, 10], [25, 12]], { stage: 'bracket', bracket_round_name: 'Final', pool_id: null, scheduled_at: '2026-12-19T18:00:00Z' }),
    ]
    const r = myTournamentResult('me', matches, { first: 'me', second: 'z', thirds: [] }, [{ poolKey: 'p1', name: 'Pool A', rows: [{ teamId: 'y' }, { teamId: 'me' }] }], PODIUM_LABELS)
    expect(r.place).toBe('Champion')
    expect([r.wins, r.losses, r.setsWon, r.setsLost]).toEqual([2, 1, 5, 2])
    expect(r.pointDiff).toBe(12 - 2 + 28)
    expect(r.poolFinish).toBe('2nd · Pool A')
    expect(r.games.map(g => g.id)).toEqual(['g3', 'g2', 'g1'])
    expect(r.games[1]).toMatchObject({ won: false, stage: 'Pool A', score: '23-25, 25-20, 10-15' })
  })
})
