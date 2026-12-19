import React from 'react'
import { act, render } from '@testing-library/react-native'
import { SessionProvider, useSession } from '../contexts/session'
import type { SessionState } from '../types'

let mockResolveGetSession: (value: { data: { session: unknown } }) => void = () => {}
let mockStored: unknown = null
let mockSaved: unknown = null
let mockAuthEvent: (event: string, session: unknown) => void = () => {}
jest.mock('../lib/supabase', () => ({
  readStoredSession: () => mockStored,
  loadStoredSession: async () => mockSaved,
  supabase: {
    auth: {
      getSession: () => new Promise(r => { mockResolveGetSession = r }),
      onAuthStateChange: (fn: typeof mockAuthEvent) => { mockAuthEvent = fn; return { data: { subscription: { unsubscribe: () => {} } } } },
    },
  },
}))

let seen: SessionState | null = null
function Probe() {
  seen = useSession()
  return null
}

beforeEach(() => {
  mockStored = null
  mockSaved = null
  seen = null
})

describe('SessionProvider', () => {
  it('draws for the saved viewer before getSession (and its token refresh) resolves', async () => {
    mockStored = { user: { id: 'u1' }, refresh_token: 'r' }
    render(<SessionProvider><Probe /></SessionProvider>)
    expect(seen).toMatchObject({ userId: 'u1', loading: false, isGuest: false })

    // getSession then decides: here the refresh failed and nobody is signed in.
    await act(async () => { mockResolveGetSession({ data: { session: null } }) })
    expect(seen).toMatchObject({ userId: null, loading: false, isGuest: true })
  })

  it('waits for getSession when nothing is saved', async () => {
    render(<SessionProvider><Probe /></SessionProvider>)
    expect(seen).toMatchObject({ userId: null, loading: true, isGuest: false })
    await act(async () => { mockResolveGetSession({ data: { session: { user: { id: 'u2' } } } }) })
    expect(seen).toMatchObject({ userId: 'u2', loading: false })
  })

  // #556: an expired token can't be refreshed without a connection. supabase-js then answers "no
  // session" but keeps the saved one; reading that as a sign-out also wiped the device's copies.
  describe('no connection and an expired token', () => {
    const saved = { user: { id: 'u1' }, refresh_token: 'r' }

    it('web: the saved viewer stays signed in', async () => {
      mockStored = saved
      mockSaved = saved
      const owners: (string | null)[] = []
      function Owners() { owners.push(useSession().userId); return null }
      render(<SessionProvider><Probe /><Owners /></SessionProvider>)
      await act(async () => { mockAuthEvent('INITIAL_SESSION', null); mockResolveGetSession({ data: { session: null } }) })
      expect(seen).toMatchObject({ userId: 'u1', isGuest: false })
      expect(owners.slice(owners.indexOf('u1'))).not.toContain(null)
    })

    it('phones: the saved viewer shows without waiting for getSession to give up', async () => {
      mockSaved = saved
      render(<SessionProvider><Probe /></SessionProvider>)
      await act(async () => {})
      expect(seen).toMatchObject({ userId: 'u1', loading: false })
    })

    it('a real sign-out still signs out', async () => {
      mockStored = saved
      mockSaved = saved
      render(<SessionProvider><Probe /></SessionProvider>)
      await act(async () => { mockSaved = null; mockAuthEvent('SIGNED_OUT', null) })
      expect(seen).toMatchObject({ userId: null, isGuest: true })
    })

    it('signing in while storage is being read is not undone by it', async () => {
      render(<SessionProvider><Probe /></SessionProvider>)
      await act(async () => {
        mockResolveGetSession({ data: { session: null } })
        await Promise.resolve()
        mockAuthEvent('SIGNED_IN', { user: { id: 'u3' } })
      })
      expect(seen).toMatchObject({ userId: 'u3' })
    })
  })
})
