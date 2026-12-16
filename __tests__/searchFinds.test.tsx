import React from 'react'
import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { fireEvent, render } from '@testing-library/react-native'
import { Text } from '../components/ui/Text'
import { SearchSection } from '../components/search/SearchSection'
import { SEARCH_COPY, searchPrompt } from '../constants/copy'
import { fetchSearch } from '../hooks/search/api'
import { gamesByTime, peopleNamed, programsNamed } from '../hooks/search/rules'
import { programsForRegion } from '../utils/externalPrograms'
import type { EventWithDetails, ExternalProgram, ExternalSession, MemberSearchResult, SearchHost } from '../types'

/**
 * Search finds what its box names (#730). On Dec 16 2026 the box said "Search games, clubs, players":
 * no player was ever found, and "league" found none of Austin's 34 leagues.
 */

const mockRpc = jest.fn()
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (n: string, a: unknown) => mockRpc(n, a) } }))
jest.mock('../utils/eventCardPreviews', () => ({ attachEventCardPreviews: (e: unknown) => Promise.resolve(e) }))

const ROOT = join(__dirname, '..')
const EMPTY = { events: [], external: [], hosts: [], clubs: [] }
const member = (id: string) => ({ id, username: id, first_name: null, last_name: null, avatar_url: null, position: [], created_at: 'x' }) as MemberSearchResult
const host = (id: string, upcoming: number) => ({ id, username: id, first_name: null, last_name: null, avatar_url: null, upcoming }) as SearchHost
const program = (id: string, f: Partial<ExternalProgram>) => ({
  id, kind: 'league', region: 'austin', state: 'TX', title: 'Tuesday Co-ed 4s', org: 'ACES', venue: 'ATX Beach', status: 'open', starts_on: '2030-02-01', ends_on: '2030-03-01', registration_deadline: '2030-01-20', divisions: [], ...f,
}) as unknown as ExternalProgram
const programs = programsForRegion([
  program('l1', {}), program('l2', { title: 'Sunday Indoor', org: 'Sports & Social Club', venue: 'Rec Center' }),
  program('t1', { kind: 'tournament', title: 'Holiday Spikes', org: 'Vex Volleyball', starts_on: '2030-01-12', ends_on: '2030-01-12' }),
  program('h1', { region: 'houston' }),
], 'austin', '2030-01-05')
const find = (q: string) => programsNamed(programs, q).map(p => p.id)

describe('leagues and tournaments', () => {
  it('are found by kind, organizer, venue and title, in this city only', () => {
    expect(find('league')).toEqual(['l1', 'l2'])
    expect(find('Leagues')).toEqual(['l1', 'l2'])
    expect(find('tournaments')).toEqual(['t1'])
    expect(find('aces')).toEqual(['l1'])
    expect(find('atx beach')).toEqual(['t1', 'l1'])
    expect(find('coed')).toEqual(['l1'])
    expect(find('co-ed')).toEqual(['l1'])
  })
  it('need every word, and nothing matches nothing', () => {
    expect(find('aces league')).toEqual(['l1'])
    expect(find('aces tournament')).toEqual([])
    expect(find('  ')).toEqual([])
    expect(programsNamed(null, 'league')).toEqual([])
  })
})

describe('players', () => {
  beforeEach(() => mockRpc.mockReset().mockImplementation((n: string) => Promise.resolve(n === 'search_members' ? { data: [member('me'), member('ethan')], error: null } : { data: EMPTY, error: null })))

  it('are asked for when signed in, without the viewer', async () => {
    expect((await fetchSearch('ethan', 'upcoming', 'austin', 'me')).players.map(p => p.id)).toEqual(['ethan'])
    expect(mockRpc.mock.calls.map(c => c[0])).toEqual(['search_feed', 'search_members'])
  })
  it('are never asked for by a guest, or among past games', async () => {
    await fetchSearch('ethan', 'upcoming', 'austin', null)
    await fetchSearch('ethan', 'mine_past', 'austin', 'me')
    expect(mockRpc.mock.calls.map(c => c[0])).toEqual(['search_feed', 'search_feed'])
  })
  it('a refused player search leaves the rest; a refused search throws', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    mockRpc.mockImplementation((n: string) => Promise.resolve(n === 'search_members' ? { data: null, error: { message: 'Too many requests' } } : { data: { ...EMPTY, hosts: [host('h', 1)] }, error: null }))
    expect(await fetchSearch('h', 'upcoming', 'austin', 'me')).toMatchObject({ hosts: [{ id: 'h' }], players: [] })
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
    mockRpc.mockResolvedValue({ data: null, error: { message: 'down' } })
    await expect(fetchSearch('h', 'upcoming', 'austin', null)).rejects.toEqual({ message: 'down' })
  })
  it('hosts come first, nobody twice, and no one the viewer blocked', () => {
    expect(peopleNamed([host('a', 2)], [member('b'), member('a'), member('c')], new Set(['c'])).map(p => [p.id, p.upcoming])).toEqual([['a', 2], ['b', 0]])
    expect(peopleNamed([host('a', 2)], [], new Set(['a']))).toEqual([])
  })
})

it('vteam games and outside sessions are one list in time order', () => {
  const ev = (id: string, event_date: string) => ({ id, event_date }) as EventWithDetails
  const x = { id: 'x', title: 'Open gym', venue: 'Gym', starts_at: '2030-01-06T01:00:00+00:00', ends_at: null } as unknown as ExternalSession
  const games = [ev('late', '2030-01-07T01:00:00'), ev('soon', '2030-01-05T01:00:00')]
  expect(gamesByTime(games, [x], false).map(e => e.id)).toEqual(['soon', 'external:x', 'late'])
  expect(gamesByTime(games, [], true).map(e => e.id)).toEqual(['late', 'soon'])
})

it('a section shows three, then all of them', () => {
  const r = render(<SearchSection title="Players" items={[1, 2, 3, 4, 5]} testID="s">{shown => <Text testID="n">{shown.length}</Text>}</SearchSection>)
  expect(r.getByTestId('n').props.children).toBe(3)
  fireEvent.press(r.getByTestId('s-all'))
  expect(r.getByTestId('n').props.children).toBe(5)
  expect(r.queryByTestId('s-all')).toBeNull()
})

describe('the box names only what Search finds', () => {
  const screen = readFileSync(join(ROOT, 'app/(app)/search.tsx'), 'utf8')
  /** Each kind a box may name → the section that shows it. */
  const SECTION: Record<string, string> = { games: 'search-games', leagues: 'search-programs', players: 'search-players', clubs: 'search-clubs', places: 'search-places' }

  it.each([[true], [false]])('guest: %s', guest => {
    const kinds = searchPrompt(guest).replace('Search ', '').split(', ')
    for (const kind of kinds) expect(screen).toContain(`testID="${SECTION[kind]}"`)
    if (guest) expect(kinds).not.toContain('players')
  })

  it('every search box takes its words from searchPrompt', () => {
    const files = (d: string): string[] => readdirSync(join(ROOT, d)).flatMap(n => (statSync(join(ROOT, d, n)).isDirectory() ? files(`${d}/${n}`) : /\.tsx$/.test(n) ? [`${d}/${n}`] : []))
    const typed = ['app', 'components'].flatMap(files).filter(f => /Search games/.test(readFileSync(join(ROOT, f), 'utf8')))
    expect(typed).toEqual([])
    for (const f of ['app/(app)/search.tsx', 'components/nav/TopBar.tsx', 'components/events/EventsHeader.tsx']) expect(readFileSync(join(ROOT, f), 'utf8')).toContain('searchPrompt(')
    expect(SEARCH_COPY.prompt).toMatch(/^Search /)
  })
})
