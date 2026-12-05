import { useCallback, useEffect } from 'react'
import { Platform } from 'react-native'
import { supabase } from '../lib/supabase'
import { getQueryData, invalidate, queryKey, setQueryData, useQuery } from '../lib/query'
import { STALE } from '../constants/cache'
import { USER_BADGE_SELECT } from '../constants/selects'
import { useSession } from '../contexts/session'
import { mergeAwardedBadges } from '../utils/badges'
import type { UserBadge, Profile } from '../types'

const BADGE_SELECT = USER_BADGE_SELECT

// Awarding scans the user's attendance/cheer history, so it runs far less often
// than the badge list is read. Explicit profile edits bypass this (see checkBadges).
const CHECK_STALE_MS = STALE.badges
const CACHE_KEY = 'useBadges:cache'

/** Cache key of a user's earned badges. */
export function badgesKey(userId: string): string {
  return queryKey('badges', userId)
}

/** When each user's badge-award scan last ran (module scope: survives the profile tab remounting). */
const lastCheckedAt = new Map<string, number>()

type CacheEntry = { userId: string; badges: UserBadge[]; fetchedAt: number }

// AsyncStorage is only available on native; on web we skip persistence.
async function readCache(): Promise<CacheEntry | null> {
  if (Platform.OS === 'web') return null
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default
    const raw = await AsyncStorage.getItem(CACHE_KEY)
    return raw ? (JSON.parse(raw) as CacheEntry) : null
  } catch {
    return null
  }
}

async function writeCache(entry: CacheEntry): Promise<void> {
  if (Platform.OS === 'web') return
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(entry))
  } catch {
    // Non-critical — ignore write failures
  }
}

async function fetchBadgeRows(userId: string): Promise<UserBadge[]> {
  const { data, error } = await supabase
    .from('user_badges')
    .select(BADGE_SELECT)
    .eq('user_id', userId)
    .order('display_order', { ascending: true, nullsFirst: false })
  if (error) throw error
  const rows = (data ?? []) as UserBadge[]
  void writeCache({ userId, badges: rows, fetchedAt: Date.now() })
  return rows
}

/**
 * The signed-in user's earned badges, on `lib/query` (cache survives unmount,
 * shared by every reader). On native the rows are also persisted to
 * AsyncStorage so a cold start paints them without waiting for the network.
 */
export function useBadges(opts?: { enabled?: boolean }) {
  const { userId } = useSession()
  const key = userId ? badgesKey(userId) : null
  const enabled = (opts?.enabled ?? true) && userId !== null

  const query = useQuery<UserBadge[]>(key, () => fetchBadgeRows(userId as string), {
    staleMs: STALE.badges,
    enabled,
  })
  const { refetch } = query

  // Cold start on native: seed from AsyncStorage when the persisted rows are still fresh.
  useEffect(() => {
    if (!enabled || !userId) return
    let cancelled = false
    void readCache().then(cached => {
      if (cancelled || !cached || cached.userId !== userId) return
      if (Date.now() - cached.fetchedAt >= STALE.badges) return
      if (getQueryData(badgesKey(userId)) === undefined) setQueryData(badgesKey(userId), cached.badges)
    })
    return () => { cancelled = true }
  }, [enabled, userId])

  /**
   * Returns the user's current badges, hitting the network only when stale (or
   * `force`). Returning the rows (not just updating the cache) lets callers use
   * them immediately — React state isn't readable until the next render.
   */
  const fetchBadges = useCallback(
    async (force = false): Promise<UserBadge[]> => {
      const rows = await refetch({ force })
      return rows ?? (key ? getQueryData<UserBadge[]>(key) : undefined) ?? []
    },
    [refetch, key],
  )

  /**
   * Ask the server to award anything newly earned (#489: the app used to write the rows itself,
   * which RLS refused, so nobody got a badge from August to December 2026). The server counts the
   * stats and writes the rows and notifications; this only merges what came back into the cache.
   *
   * Throttled to `CHECK_STALE_MS`: screen focus passes no `force`. A profile edit (details, avatar)
   * can newly qualify for `profile_complete`, so those call sites pass `force`.
   */
  const checkBadges = useCallback(
    async (_profile: Profile, force = false) => {
      if (!userId) return
      if (!force && Date.now() - (lastCheckedAt.get(userId) ?? 0) < CHECK_STALE_MS) return
      lastCheckedAt.set(userId, Date.now())
      const { data, error } = await supabase.rpc('award_my_badges')
      if (error || !data || (data as UserBadge[]).length === 0) return
      const existing = await fetchBadges()
      const k = badgesKey(userId)
      setQueryData<UserBadge[]>(k, prev => mergeAwardedBadges(prev ?? existing, data as UserBadge[]))
      void writeCache({ userId, badges: getQueryData<UserBadge[]>(k) ?? [], fetchedAt: Date.now() })
    },
    [userId, fetchBadges],
  )

  /**
   * Assign a badge to a display slot (1–3) or clear it (null). Evicts whatever
   * was in that slot. Optimistic; rolls back and refetches if a write fails.
   */
  const setDisplaySlot = useCallback(
    async (badgeType: string, slot: number | null, displayTier?: number | null) => {
      if (!userId) return
      const k = badgesKey(userId)
      const previous = getQueryData<UserBadge[]>(k) ?? []
      const next = previous.map(b => {
        if (b.badge_type === badgeType) return { ...b, display_order: slot, display_tier: displayTier ?? null }
        if (slot !== null && b.display_order === slot) return { ...b, display_order: null }
        return b
      })
      setQueryData<UserBadge[]>(k, next)
      void writeCache({ userId, badges: next, fetchedAt: Date.now() })

      try {
        // Persist: clear the slot first, then assign.
        if (slot !== null) {
          const { error } = await supabase
            .from('user_badges')
            .update({ display_order: null })
            .eq('user_id', userId)
            .eq('display_order', slot)
            .neq('badge_type', badgeType)
          if (error) throw error
        }
        const { error } = await supabase
          .from('user_badges')
          .update({ display_order: slot, display_tier: displayTier ?? null })
          .eq('user_id', userId)
          .eq('badge_type', badgeType)
        if (error) throw error
      } catch {
        setQueryData<UserBadge[]>(k, previous)
        invalidate(k)
      }
    },
    [userId],
  )

  return { badges: query.data ?? EMPTY_BADGES, loading: query.isLoading, fetchBadges, checkBadges, setDisplaySlot }
}

const EMPTY_BADGES: UserBadge[] = []
