import React from 'react'
import { readFileSync } from 'fs'
import { act, render } from '@testing-library/react-native'
import { __resetQueryCache } from '../lib/query'
import { reportRequest } from '../lib/serverHealth'
import { MAX_FILE_BYTES } from '../lib/deviceStore'
import { clearOfflineCopies } from '../lib/offlineClear'
import { forgetOfflineTournament, offlineTournament, offlineTournaments, saveOfflineTournaments } from '../lib/offlineTournaments'
import { OFFLINE_MAX_CHARS } from '../utils/offlineGames'
import {
  isMyTournament, keepsTournament, mergeOfflineTournaments, OFFLINE_TOURNAMENTS_MAX, OFFLINE_TOURNAMENTS_MAX_CHARS, packOfflineTournaments, usableOfflineTournaments,
} from '../utils/offlineTournaments'
import { keepMyTournaments, keepTournament } from '../hooks/tournament/offline/keepMyTournaments'
import { KEEP_OPENED_MS, useTournamentData } from '../hooks/tournament/useTournamentData'
import { OverviewTab } from '../components/tournament/OverviewTab'
import { TeamsTab } from '../components/tournament/TeamsTab'
import type { OfflineTournament, Tournament, TournamentTeamWithRoster } from '../types'

// #556: the viewer's tournaments open with no signal, from a copy that is theirs, recent and bounded.
const mockMemory = new Map<string, string>()
jest.mock('../lib/deviceStore', () => ({
  ...jest.requireActual('../lib/deviceStore'),
  deviceStore: () => ({ getItem: (k: string) => mockMemory.get(k) ?? null, setItem: (k: string, v: string) => { mockMemory.set(k, v) }, removeItem: (k: string) => { mockMemory.delete(k) } }),
}))
jest.mock('expo-router', () => ({ useFocusEffect: () => {}, useRouter: () => ({}) }))

let mockOffline = false
let mockTables: Record<string, unknown> = {}
let mockReads: string[] = []
jest.mock('../lib/supabase', () => {
  const query = (name: string) => {
    let one = false
    const b: Record<string, unknown> = {}
    for (const op of ['select', 'eq', 'neq', 'order', 'limit', 'lt', 'gte', 'in']) b[op] = () => b
    b.maybeSingle = () => { one = true; return b }
    b.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => {
      mockReads.push(name)
      const rows = (mockTables[name] ?? []) as unknown[]
      const answer = mockOffline ? { data: null, error: { message: 'Failed to fetch' } } : { data: one ? rows[0] ?? null : rows, error: null }
      return Promise.resolve(answer).then(ok, no)
    }
    return b
  }
  return { supabase: { from: query, rpc: () => query('rpc') } }
})

const HOUR = 3_600_000
const DAY = 24 * HOUR
const now = Date.now()
const iso = (ms: number) => new Date(ms).toISOString()
const row = (id: string, startsIn: number, f: Partial<Tournament> = {}) => ({
  id, title: id, created_by: 'host', status: 'published', start_date: iso(now + startsIn), format: 'pool_bracket', bracket_type: 'single', price: 0,
  max_teams: 8, min_roster_size: 2, max_roster_size: 4, skill_levels: [], location: 'Gym', team_mode: 'captains', ...f,
}) as unknown as Tournament
const member = (user_id: string) => ({ id: `m-${user_id}`, team_id: 'team', user_id, is_captain: true, joined_at: 'x', profiles: { id: user_id, username: user_id, first_name: user_id, last_name: null, avatar_url: null, skill_level: null, position: null } })
const teamRow = (user: string) => ({ id: 'team', tournament_id: 't1', name: 'Dig Deep', captain_user_id: user, status: 'registered', is_approved: true, is_paid: false, seed: 1, created_at: 'x', tournament_team_members: [member(user)] })
function copy(id: string, startsIn: number, savedAt = now - 2 * HOUR, f: Partial<Tournament> = {}): OfflineTournament {
  const { tournament_team_members, ...team } = teamRow('me')
  return {
    savedAt, tournament: row(id, startsIn, f), rules: null, prizes: [], matches: [], pools: [], divisions: [], announcements: [],
    teams: [{ ...team, members: tournament_team_members }] as unknown as TournamentTeamWithRoster[],
    mine: { team: team as never, profile: null },
  }
}
/** The whole tournament as the one request answers it. */
const whole = (id: string, user = 'me') => ({
  ...row(id, DAY), tournament_rules: null, tournament_prizes: [], tournament_pools: [], tournament_divisions: [], tournament_comments: [],
  tournament_teams: [teamRow(user)],
  tournament_matches: [{ id: 'm2', round: 2, match_number: 1, tournament_sets: [] }, { id: 'm1', round: 1, match_number: 1, tournament_sets: [{ set_number: 2, team_a_score: 25, team_b_score: 9 }, { set_number: 1, team_a_score: 20, team_b_score: 25 }] }],
})

beforeEach(() => {
  __resetQueryCache()
  reportRequest('ok') // not __resetServerHealth: that also drops lib/query's recovery listener
  mockMemory.clear()
  mockOffline = false
  mockReads = []
  mockTables = {}
})

describe('which tournaments are kept', () => {
  it('the host\'s and a team member\'s', () => {
    expect(isMyTournament(row('a', DAY), null, 'host')).toBe(true)
    expect(isMyTournament(row('a', DAY), { id: 'team' }, 'me')).toBe(true)
    expect(isMyTournament(row('a', DAY), null, 'me')).toBe(false)
  })
  it('coming ones, a season still running, and a finished one for a week', () => {
    expect(keepsTournament(row('a', 60 * DAY), now)).toBe(true)
    expect(keepsTournament(row('a', -40 * DAY, { status: 'in_progress' }), now)).toBe(true)
    expect(keepsTournament(row('a', -6 * DAY, { status: 'completed' }), now)).toBe(true)
    expect(keepsTournament(row('a', -8 * DAY, { status: 'completed' }), now)).toBe(false)
  })
  it('the nearest to today when there are many, and a later read wins', () => {
    const many = [9, 8, 1, 7, 2, 3, 4].map(d => copy(`d${d}`, d * DAY))
    expect(mergeOfflineTournaments(many, [], now).map(t => t.tournament.id)).toEqual(['d1', 'd2', 'd3', 'd4', 'd7'])
    expect(OFFLINE_TOURNAMENTS_MAX).toBe(5)
    const old = copy('a', DAY, now - 2 * HOUR), later = copy('a', DAY, now - HOUR)
    expect(mergeOfflineTournaments([later], [old], now)).toEqual([later])
    expect(mergeOfflineTournaments([old], [later], now)).toEqual([later])
  })
})

describe('size', () => {
  it('a 60-team tournament with 10 on each team and 200 games fits', () => {
    const uuid = (n: number) => `d4000000-0000-4000-8000-${String(n).padStart(12, '0')}`
    const base = copy('big', DAY)
    const teams = Array.from({ length: 60 }, (_, t) => ({ ...base.teams[0], id: uuid(t), tournament_id: uuid(1), captain_user_id: uuid(t), name: `Team number ${t}`, created_at: iso(now), members: Array.from({ length: 10 }, (_, i) => ({
      id: uuid(t * 10 + i), team_id: uuid(t), user_id: uuid(i), is_captain: false, joined_at: iso(now),
      profiles: { id: uuid(i), username: 'somebody_long', first_name: 'Christopher', last_name: 'Montgomery', avatar_url: `${uuid(i)}/avatar-1766150000000.jpg`, skill_level: 'aa_plus', position: 'outside_hitter' },
    })) }))
    const matches = Array.from({ length: 200 }, (_, n) => ({
      id: uuid(n), tournament_id: uuid(1), pool_id: uuid(2), stage: 'pool_play', round: 1, match_number: n, team_a_id: uuid(3), team_b_id: uuid(4), court: 'Court 10', scheduled_at: iso(now),
      status: 'completed', winner_id: uuid(3), bracket_round_name: null, is_losers_bracket: false, ref_team_id: uuid(5), division_id: uuid(6), sets: [1, 2, 3].map(s => ({ set_number: s, team_a_score: 25, team_b_score: 20 })),
    }))
    const big = { ...base, teams, matches } as unknown as OfflineTournament
    saveOfflineTournaments('me', [big], now)
    expect(offlineTournament('me', 'big')?.teams).toHaveLength(60)
  })
  it('never passes the limit, and drops the furthest first', () => {
    const big = (id: string, d: number) => copy(id, d * DAY, now, { description: 'x'.repeat(250_000) })
    const json = packOfflineTournaments({ v: 1, owner: 'me', checkedAt: 0, tournaments: [big('a', 1), big('b', 2), big('c', 3)] })
    expect(json.length).toBeLessThanOrEqual(OFFLINE_TOURNAMENTS_MAX_CHARS)
    expect(usableOfflineTournaments(JSON.parse(json), 'me')!.tournaments.map(t => t.tournament.id)).toEqual(['a', 'b'])
  })
  it('fits a phone file (a bigger one is silently not saved), and everything kept stays under 2 MB', () => {
    expect(OFFLINE_TOURNAMENTS_MAX_CHARS).toBeLessThan(MAX_FILE_BYTES)
    const cap = (file: string) => Number(readFileSync(file, 'utf8').match(/MAX_BYTES = ([\d_]+)/)![1].replace(/_/g, ''))
    expect(OFFLINE_TOURNAMENTS_MAX_CHARS + OFFLINE_MAX_CHARS + cap('utils/feedSnapshot.ts') + cap('lib/querySnapshot.ts')).toBeLessThan(2_000_000)
  })
})

describe('the copy on the device', () => {
  it('is only ever read by its owner, and goes on sign-out with the games', () => {
    saveOfflineTournaments('me', [copy('a', DAY), copy('b', 2 * DAY)], now)
    expect(offlineTournaments('someone-else')).toEqual([])
    forgetOfflineTournament('me', 'a')
    expect(offlineTournaments('me').map(t => t.tournament.id)).toEqual(['b'])
    clearOfflineCopies()
    expect(mockMemory.size).toBe(0)
  })
  it('a damaged copy reads as nothing', () => {
    mockMemory.set('vteam.offlineTournaments', '{"v":1,"owner":"me","tournaments":[null,{"savedAt":1,"tournament":{"id":"a"}}]}')
    expect(offlineTournaments('me')).toEqual([])
    mockMemory.set('vteam.offlineTournaments', 'not json')
    expect(offlineTournaments('me')).toEqual([])
  })
})

describe('keeping tournaments that were never opened', () => {
  it('asks once an hour, and keeps each whole: the games in order, the viewer\'s team', async () => {
    mockTables = { tournament_team_members: [{ tournament_teams: { tournaments: row('t1', DAY) } }], tournaments: [whole('t1')] }
    expect(await keepMyTournaments('me')).toBe(true)
    const kept = offlineTournament('me', 't1')!
    expect(kept.matches.map(m => [m.id, m.sets.map(s => s.set_number)])).toEqual([['m1', [1, 2]], ['m2', []]])
    expect(kept.mine).toMatchObject({ team: { name: 'Dig Deep' }, profile: { username: 'me' } })
    expect(kept.tournament).not.toHaveProperty('tournament_teams')
    const reads = mockReads.length
    expect(await keepMyTournaments('me')).toBe(false)
    expect(mockReads).toHaveLength(reads)
  })
  it('one the viewer is out of is dropped; a failed read keeps it', async () => {
    saveOfflineTournaments('me', [copy('t1', DAY)], now)
    mockOffline = true
    await expect(keepMyTournaments('me')).rejects.toBeTruthy()
    expect(offlineTournament('me', 't1')).not.toBeNull()
    mockOffline = false
    mockTables = { tournaments: [whole('t1', 'someone-else')] }
    await keepMyTournaments('me')
    expect(offlineTournament('me', 't1')).toBeNull()
  })
  it('one just opened is read unless its copy is under an hour old', async () => {
    mockTables = { tournaments: [whole('t1')] }
    await keepTournament('me', 't1')
    await keepTournament('me', 't1')
    expect(mockReads).toEqual(['tournaments'])
  })
})

let data!: ReturnType<typeof useTournamentData>
function Page({ schedule = false }: { schedule?: boolean }) { data = useTournamentData('t1', 'me', { loadMatches: schedule }); return null }
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise(r => setTimeout(r, 0)) })
const online = (title: string, team = true) => {
  mockTables = {
    tournaments: [row('t1', DAY, { title })], tournament_teams: [teamRow('me')], tournament_matches: [{ id: 'm1', round: 1, match_number: 1, tournament_sets: [] }],
    tournament_team_members: team ? [{ team_id: 'team', tournament_teams: { id: 'team', status: 'registered', name: 'Dig Deep' } }] : [],
  }
}

describe('a tournament page', () => {
  it('with no signal opens on the saved copy, schedule and all, dated when it was read', async () => {
    const saved = { ...copy('t1', DAY), announcements: [{ id: 'c1', body: 'Check in at 8:30' }] } as unknown as OfflineTournament
    saveOfflineTournaments('me', [saved], now)
    mockOffline = true
    render(<Page />)
    expect(data.core.data?.tournament?.title).toBe('t1')
    await settle()
    expect(data).toMatchObject({ readAt: saved.savedAt, savedAnnouncements: [{ id: 'c1' }], core: { isLoading: false }, matches: { data: [] }, mine: { data: { team: { name: 'Dig Deep' } } } })
    // Mounted again (the desktop frame does this), it is still the saved copy, announcements and all.
    render(<Page />)
    await settle()
    expect(data).toMatchObject({ readAt: saved.savedAt, savedAnnouncements: [{ id: 'c1' }] })
    // The failed reads never count as a new copy.
    expect(offlineTournament('me', 't1')?.savedAt).toBe(saved.savedAt)
  })
  it('with a connection the server replaces the saved copy, on the device too', async () => {
    saveOfflineTournaments('me', [copy('t1', DAY)], now)
    online('From the server')
    render(<Page />)
    await settle()
    expect(data.core.data?.tournament?.title).toBe('From the server')
    expect(data.matches.data).toHaveLength(1)
    expect(offlineTournament('me', 't1')).toMatchObject({ tournament: { title: 'From the server' }, matches: [{ id: 'm1' }] })
    expect(offlineTournament('me', 't1')!.savedAt).toBeGreaterThanOrEqual(now)
  })
  it('opening the schedule keeps it; withdrawing drops it', async () => {
    online('Mine')
    render(<Page schedule />)
    await settle()
    expect(offlineTournament('me', 't1')).not.toBeNull()
    online('Mine', false)
    await act(async () => { await data.mine.refetch({ force: true }) })
    expect(offlineTournament('me', 't1')).toBeNull()
  })
  it('opening only Overview keeps the whole of it a little later', async () => {
    online('Mine')
    render(<Page />)
    await settle()
    expect(offlineTournament('me', 't1')).toBeNull()
    mockTables = { ...mockTables, tournaments: [whole('t1')] }
    await act(async () => { await new Promise(r => setTimeout(r, KEEP_OPENED_MS + 100)) })
    expect(offlineTournament('me', 't1')?.matches).toHaveLength(2)
  }, 10_000)
})

// The page opens offline now, so nothing on it may look like it can still be changed.
describe('its buttons with no signal', () => {
  const noop = () => {}
  const teams = copy('t1', DAY).teams
  const overview = (over: object) => (
    <OverviewTab
      tournament={row('t1', DAY)} rules={null} prizes={[]} teams={teams} myTeam={null} invites={[]} announcements={[]} isCreator={false} registrationOpen
      withdrawing={false} publishing={false} acceptingInviteId={null} onGoToTeams={noop} onWithdraw={noop} onRegister={noop} onSignUpSolo={noop} signingUp={false}
      onMakeTeams={noop} onAcceptInvite={noop} onDeclineInvite={noop} onAddAnnouncement={noop} onAddPrize={noop} onDeletePrize={noop} onPublish={noop}
      registeredTeams={1} podium={null} teamName={() => 'x'} myResult={null} {...over}
    />
  )
  const goOffline = () => act(() => { reportRequest('network'); reportRequest('network') })

  it('Register, Withdraw and Sign up solo are disabled and say why', () => {
    const view = render(<>{overview({})}{overview({ myTeam: teams[0] })}{overview({ tournament: row('t2', DAY, { team_mode: 'solo' }) })}</>)
    goOffline()
    for (const id of ['register-team', 'withdraw-needs-connection', 'solo-needs-connection']) {
      const button = view.getByTestId(id)
      expect(button.props.accessibilityState?.disabled ?? button.props['aria-disabled']).toBe(true)
    }
    expect(view.getAllByText('Needs a connection')).toHaveLength(3)
  })
  it('the host\'s tools go, and come back with the connection', () => {
    const actions = { onInvite: noop, onMovePlayer: noop, onApprove: noop, onMarkPaid: noop, onRemove: noop, onAssign: noop, onRequestJoin: noop, onApproveRequest: noop, onDeclineRequest: noop }
    const view = render(<>
      {overview({ isCreator: true, myTeam: teams[0], tournament: row('t1', DAY, { status: 'draft' }) })}
      <TeamsTab teams={[...teams, { ...teams[0], id: 'other' }]} myTeam={teams[0]} viewerId="me" isCreator registrationOpen joinRequests={[]} actions={actions} onSetSeeds={noop} soloMode={false} onMakeTeams={noop} />
    </>)
    const tools = () => [view.queryByLabelText('Post announcement'), view.queryByLabelText('Add prize'), view.queryByTestId('publish-tournament'), view.queryByTestId('set-seeds'), view.queryByText('Invite players'), ...view.queryAllByText('Remove')].filter(Boolean)
    expect(tools()).toHaveLength(7)
    goOffline()
    expect(tools()).toEqual([])
    act(() => { reportRequest('ok') })
    expect(tools()).toHaveLength(7)
  })
})
