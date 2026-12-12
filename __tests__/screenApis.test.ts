/**
 * Refactor 2/12 (ideas/refactor-plan.md): the Supabase calls ten screens made themselves now live
 * in api modules. These pin each call's shape (table, columns, filters, order) and its error
 * handling, so the move from the screens is provably the same requests.
 */
type Result = { data?: unknown; error?: unknown }

const calls: { table: string; chain: [string, unknown[]][] }[] = []
let next: Result = { data: null, error: null }

/** A query builder that records every method called on it and resolves to `next` when awaited. */
function mockBuilder(table: string) {
  const entry = { table, chain: [] as [string, unknown[]][] }
  calls.push(entry)
  const b: Record<string, unknown> = {}
  for (const m of ['select', 'insert', 'update', 'eq', 'order', 'single', 'maybeSingle']) {
    b[m] = (...args: unknown[]) => { entry.chain.push([m, args]); return b }
  }
  b.then = (ok: (r: Result) => unknown, fail: (e: unknown) => unknown) => Promise.resolve({ data: null, error: null, ...next }).then(ok, fail)
  return b
}

const mockAuth = {
  signInWithPassword: jest.fn(),
  signUp: jest.fn(),
  updateUser: jest.fn(),
  signOut: jest.fn(),
  getSession: jest.fn(),
  onAuthStateChange: jest.fn(),
}

jest.mock('../lib/supabase', () => ({
  supabase: { from: (t: string) => mockBuilder(t), get auth() { return mockAuth } },
  recoveryLinkAtStart: 'expired',
}))

import { CLUB_LIST_MY_MEMBERSHIP, CLUB_LIST_SELECT_BASE, createClub, fetchClubList, fetchOwnedClubs } from '../hooks/club/api'
import { insertFeedback } from '../hooks/settings/api'
import { insertEventTemplate } from '../hooks/host/api'
import {
  isUsernameTaken, recoveryLinkAtStart, saveProfileNames, setNewPassword, signInWithEmail, signUpWithEmail, watchRecoverySession,
} from '../hooks/accounts/api'

const boom = { message: 'boom', code: '42501' }

beforeEach(() => {
  calls.length = 0
  next = { data: null, error: null }
  jest.clearAllMocks()
})

describe('clubs (Clubs tab, Create club, Settings → Payments, host form)', () => {
  it('reads the list newest first, with the viewer’s membership when signed in', async () => {
    next = { data: [{ id: 'c1' }] }
    await expect(fetchClubList('u1')).resolves.toEqual([{ id: 'c1' }])
    expect(calls).toEqual([{ table: 'clubs', chain: [
      ['select', [`${CLUB_LIST_SELECT_BASE}, ${CLUB_LIST_MY_MEMBERSHIP}`]],
      ['order', ['created_at', { ascending: false }]],
      ['eq', ['my_membership.user_id', 'u1']],
    ] }])
  })

  it('reads the list without the membership embed for a guest, and an empty list for no rows', async () => {
    await expect(fetchClubList(null)).resolves.toEqual([])
    expect(calls[0].chain).toEqual([['select', [CLUB_LIST_SELECT_BASE]], ['order', ['created_at', { ascending: false }]]])
    expect(CLUB_LIST_SELECT_BASE).toContain('club_members(count)')
    expect(CLUB_LIST_MY_MEMBERSHIP).toBe('my_membership:club_members(club_id, user_id, role, joined_at)')
  })

  it('throws a failed list read', async () => {
    next = { error: boom }
    await expect(fetchClubList(null)).rejects.toBe(boom)
  })

  it('creates a club and returns its id; throws the error as is', async () => {
    const row = { name: 'Sand Sharks', created_by: 'u1', membership_type: 'open', description: null, major_city_id: 'm1' }
    next = { data: { id: 'c9' } }
    await expect(createClub(row)).resolves.toBe('c9')
    expect(calls[0]).toEqual({ table: 'clubs', chain: [['insert', [row]], ['select', ['id']], ['single', []]] })
    next = { data: null }
    await expect(createClub(row)).resolves.toBeNull()
    next = { error: boom }
    await expect(createClub(row)).rejects.toBe(boom)
  })

  it('reads the clubs a host owns, dropping memberships whose club is gone', async () => {
    next = { data: [{ club_id: 'a', clubs: { id: 'a', name: 'A' } }, { club_id: 'b', clubs: null }] }
    await expect(fetchOwnedClubs('u1')).resolves.toEqual([{ id: 'a', name: 'A' }])
    expect(calls[0]).toEqual({ table: 'club_members', chain: [
      ['select', ['club_id, clubs (id, name)']], ['eq', ['user_id', 'u1']], ['eq', ['role', 'owner']],
    ] })
    next = { error: boom }
    await expect(fetchOwnedClubs('u1')).rejects.toBe(boom)
  })
})

describe('settings and host', () => {
  it('saves feedback and returns the new id; throws on error', async () => {
    const row = { user_id: 'u1', kind: 'bug', priority: 'high', title: 'T', description: 'D' }
    next = { data: { id: 'f1' } }
    await expect(insertFeedback(row)).resolves.toBe('f1')
    expect(calls[0]).toEqual({ table: 'feedback_submissions', chain: [['insert', [row]], ['select', ['id']], ['single', []]] })
    next = { error: boom }
    await expect(insertFeedback(row)).rejects.toBe(boom)
  })

  it('saves a template; throws on error', async () => {
    const row = { user_id: 'u1', name: 'Tue', title: 'Tue', description: null, location: null, max_attendees: 12 }
    await expect(insertEventTemplate(row)).resolves.toBeUndefined()
    expect(calls[0]).toEqual({ table: 'user_event_templates', chain: [['insert', [row]]] })
    next = { error: boom }
    await expect(insertEventTemplate(row)).rejects.toBe(boom)
  })
})

describe('accounts (sign in, sign up, reset password)', () => {
  it('passes the recovery link read at start through', () => {
    expect(recoveryLinkAtStart).toBe('expired')
  })

  it('signs in with email and hands back the error unchanged', async () => {
    mockAuth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: null })
    await expect(signInWithEmail('a@b.co', 'pw')).resolves.toBeNull()
    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.co', password: 'pw' })
    const tooMany = { status: 429, message: 'Slow down' }
    mockAuth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: tooMany })
    await expect(signInWithEmail('a@b.co', 'pw')).resolves.toBe(tooMany)
  })

  it('checks a username by exact match; a failed read counts as free', async () => {
    next = { data: { id: 'p1' } }
    await expect(isUsernameTaken('a_b')).resolves.toBe(true)
    expect(calls[0]).toEqual({ table: 'profiles', chain: [['select', ['id']], ['eq', ['username', 'a_b']], ['maybeSingle', []]] })
    next = { data: null }
    await expect(isUsernameTaken('a_b')).resolves.toBe(false)
    next = { data: null, error: boom }
    await expect(isUsernameTaken('a_b')).resolves.toBe(false)
  })

  it('signs up with the metadata the profile trigger reads, returning Supabase’s answer', async () => {
    const answer = { data: { user: null, session: null }, error: null }
    mockAuth.signUp.mockResolvedValueOnce(answer)
    const meta = { username: 'kai', first_name: 'Kai', last_name: 'Reef', terms_version: '1' }
    await expect(signUpWithEmail('k@r.co', 'pw', meta)).resolves.toBe(answer)
    expect(mockAuth.signUp).toHaveBeenCalledWith({ email: 'k@r.co', password: 'pw', options: { data: meta } })
  })

  it('writes the names on the profile and ignores a failure', async () => {
    next = { error: boom }
    await expect(saveProfileNames('u1', 'Kai', 'Reef')).resolves.toBeUndefined()
    expect(calls[0]).toEqual({ table: 'profiles', chain: [['update', [{ first_name: 'Kai', last_name: 'Reef' }]], ['eq', ['id', 'u1']]] })
  })

  it('watches for the recovery sign-in, and for a session that already exists', async () => {
    let listener: (event: string) => void = () => {}
    const unsubscribe = jest.fn()
    mockAuth.onAuthStateChange.mockImplementation((cb: (event: string) => void) => { listener = cb; return { data: { subscription: { unsubscribe } } } })
    mockAuth.getSession.mockResolvedValue({ data: { session: null } })
    const onReady = jest.fn()
    const stop = watchRecoverySession(onReady)
    await Promise.resolve()
    expect(onReady).not.toHaveBeenCalled()
    listener('TOKEN_REFRESHED')
    expect(onReady).not.toHaveBeenCalled()
    listener('PASSWORD_RECOVERY')
    listener('SIGNED_IN')
    expect(onReady).toHaveBeenCalledTimes(2)
    stop()
    expect(unsubscribe).toHaveBeenCalledTimes(1)

    mockAuth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } })
    const ready2 = jest.fn()
    watchRecoverySession(ready2)
    await new Promise(r => setTimeout(r, 0))
    expect(ready2).toHaveBeenCalledTimes(1)
  })

  it('sets the new password, then signs out other devices (best effort); throws a failed update', async () => {
    mockAuth.updateUser.mockResolvedValueOnce({ data: {}, error: null })
    mockAuth.signOut.mockRejectedValueOnce(new Error('offline'))
    await expect(setNewPassword('newpass1')).resolves.toBeUndefined()
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: 'newpass1' })
    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: 'others' })

    mockAuth.updateUser.mockResolvedValueOnce({ data: {}, error: boom })
    await expect(setNewPassword('newpass1')).rejects.toBe(boom)
    expect(mockAuth.signOut).toHaveBeenCalledTimes(1)
  })
})
