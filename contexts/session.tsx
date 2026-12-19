import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { loadStoredSession, readStoredSession, supabase } from '../lib/supabase'
import type { SessionState } from '../types'

const SessionContext = createContext<SessionState>({
  session: null,
  userId: null,
  isGuest: true,
  loading: true,
})

/**
 * One auth listener for the whole app. Screens read the signed-in user from here
 * instead of calling `supabase.auth.getUser()` (a network round trip to the Auth
 * server every time) or subscribing to auth changes themselves.
 *
 * `isGuest` is true once loading finishes with no session: guests can browse
 * events and clubs, and anything that needs an account shows a sign-in prompt.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    // Web: draw for the saved viewer at once. getSession() can wait seconds on a
    // token refresh; it replaces this (or signs out) when it resolves. Read after
    // mount, so the static HTML and the first client render still match.
    const stored = readStoredSession()
    if (stored) {
      setSession(stored)
      setLoading(false)
    }
    /** Bumped by every answer, so a slow look at storage never overwrites a newer one. */
    let answers = 0
    const settle = (next: Session | null) => {
      if (!active) return
      answers++
      setSession(next)
      setLoading(false)
    }
    // "No session" at startup can also mean the saved token couldn't be refreshed without a
    // connection (#556): then the saved session is still there, and so is the player. Treating it
    // as a sign-out also deleted everything kept for them on the device. A refused or signed-out
    // session is removed from storage first, so it reads as null here.
    const settleOrKeep = async (next: Session | null) => {
      if (next) { settle(next); return }
      const before = answers
      const saved = await loadStoredSession()
      if (answers === before) settle(saved)
    }
    // Phones: the same head start as the web's readStoredSession. Offline, getSession retries for
    // up to 30 s before it answers.
    if (!stored) void loadStoredSession().then(saved => { if (saved && answers === 0) settle(saved) })
    void supabase.auth.getSession().then(({ data }) => settleOrKeep(data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'INITIAL_SESSION' && !next) { void settleOrKeep(null); return }
      settle(next)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user?.id ?? null
  const value = useMemo<SessionState>(
    () => ({ session, userId, isGuest: !loading && !userId, loading }),
    [session, userId, loading],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionState {
  return useContext(SessionContext)
}
