// A game made from a club time poll (#673): its title, who hears first, and the two api calls.
const mockRpc = jest.fn()
const mockSingle = jest.fn()
const mockEq = jest.fn(() => ({ maybeSingle: mockSingle }))
const mockSelect = jest.fn(() => ({ eq: mockEq }))
const mockFrom = jest.fn(() => ({ select: mockSelect }))
jest.mock('../lib/supabase', () => ({ supabase: { from: (...a: unknown[]) => mockFrom(...(a as [])), rpc: (...a: unknown[]) => mockRpc(...a) } }))

import { pollGameTitle, votersOtherThan } from '../hooks/club/rules'
import { fetchPollOption, linkPollGame, pollKeys } from '../hooks/club/api'
import { POLL_GAME_COPY } from '../constants/copy'
import { routes } from '../utils/routes'

describe('club poll rules (#673)', () => {
  it('titles the game after the club and the day, in the city', () => {
    // Sat Dec 19 2026, 4:00 PM in Chicago (22:00 UTC).
    expect(pollGameTitle('Eastside Sand Social', '2026-12-19T22:00:00Z')).toBe('Eastside Sand Social: Sat game')
    // 11 PM Friday in Chicago is already Saturday in UTC: the city's day wins.
    expect(pollGameTitle('Eastside Sand Social', '2026-12-19T05:00:00Z')).toBe('Eastside Sand Social: Fri game')
    expect(pollGameTitle('  Zilker  ', null)).toBe('Zilker')
    expect(pollGameTitle(null, '2026-12-19T22:00:00Z')).toBeNull()
    expect(pollGameTitle('', '2026-12-19T22:00:00Z')).toBeNull()
    expect(pollGameTitle('x'.repeat(120), '2026-12-19T22:00:00Z')).toHaveLength(100)
  })

  it('counts the voters other than the owner hosting it', () => {
    const opt = { club_poll_votes: [{ user_id: 'maya' }, { user_id: 'jo' }, { user_id: 'pri' }] }
    expect(votersOtherThan(opt, 'maya')).toBe(2)
    expect(votersOtherThan(opt, null)).toBe(3)
    expect(votersOtherThan({ club_poll_votes: [] }, 'maya')).toBe(0)
  })

  it('words the caption, the switch and the toast in sentence case, singular and plural', () => {
    expect(POLL_GAME_COPY.hearFirst(6)).toBe('The 6 who picked it hear first')
    expect(POLL_GAME_COPY.hearFirst(1)).toBe('The 1 who picked it hears first')
    expect(POLL_GAME_COPY.tell(6, 'Sat 4:00 PM')).toBe('Tell the 6 who picked Sat 4:00 PM')
    expect(POLL_GAME_COPY.told(1)).toBe('Your game is live, and 1 player who picked this time was told.')
    expect(POLL_GAME_COPY.told(6)).toBe('Your game is live, and 6 players who picked this time were told.')
  })

  it('carries the poll option to the host form', () => {
    expect(routes.host({ clubId: 'c', pollId: 'p', pollOptionId: 'o' })).toBe('/host?clubId=c&pollId=p&pollOptionId=o')
  })
})

describe('club poll api (#673)', () => {
  beforeEach(() => { mockRpc.mockReset(); mockSingle.mockReset(); mockFrom.mockClear(); mockSelect.mockClear(); mockEq.mockClear() })

  it('reads an option and its voters with explicit columns, oldest vote first', async () => {
    mockSingle.mockResolvedValue({ data: { id: 'o', label: 'Sat · 4:00 PM', starts_at: null, club_poll_votes: [
      { user_id: 'b', created_at: '2026-12-10T02:00:00Z', profiles: null },
      { user_id: 'a', created_at: '2026-12-10T01:00:00Z', profiles: null },
    ] }, error: null })
    await expect(fetchPollOption('o')).resolves.toEqual({ id: 'o', label: 'Sat · 4:00 PM', starts_at: null, voters: [{ user_id: 'a', profiles: null }, { user_id: 'b', profiles: null }] })
    expect(mockFrom).toHaveBeenCalledWith('club_poll_options')
    expect(mockSelect).toHaveBeenCalledWith('id, label, starts_at, club_poll_votes(user_id, created_at, profiles(id, username, first_name, last_name, avatar_url))')
    expect(mockEq).toHaveBeenCalledWith('id', 'o')
    expect(pollKeys.option('o')).toContain('o')
  })

  it('a missing option reads as null; an error throws', async () => {
    mockSingle.mockResolvedValue({ data: null, error: null })
    await expect(fetchPollOption('gone')).resolves.toBeNull()
    mockSingle.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(fetchPollOption('o')).rejects.toEqual({ message: 'boom' })
  })

  it('links with all four arguments and returns how many were told; without an option, links only', async () => {
    mockRpc.mockResolvedValue({ data: 6, error: null })
    await expect(linkPollGame('post', 'game', 'opt', true)).resolves.toBe(6)
    expect(mockRpc).toHaveBeenCalledWith('link_poll_event', { p_post_id: 'post', p_event_id: 'game', p_option_id: 'opt', p_notify_voters: true })
    mockRpc.mockResolvedValue({ data: null, error: null })
    await expect(linkPollGame('post', 'game', null, true)).resolves.toBe(0)
    expect(mockRpc).toHaveBeenLastCalledWith('link_poll_event', { p_post_id: 'post', p_event_id: 'game' })
  })

  it('throws on an rpc error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'only club owners can link a poll' } })
    await expect(linkPollGame('post', 'game', 'opt', true)).rejects.toEqual({ message: 'only club owners can link a poll' })
  })
})
