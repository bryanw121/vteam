import { useEffect } from 'react'
import { AppState } from 'react-native'
import { supabase } from '../lib/supabase'
import { invalidate, queryKey, useMutation, useQuery } from '../lib/query'
import type { QueryResult } from '../lib/query'
import { STALE } from '../constants/cache'
import { useSession } from '../contexts/session'
import type {
  AdminReport, AdminUserActivity, AdminUserSort, ReportAction, AdminUsersPage, MetricsEvents, MetricsOverview, OnlineNow, RetentionReport, SearchTermsMetrics, TrafficSeries,
} from '../types'

/**
 * Admin usage metrics (Profile → Admin metrics). Every read is an admin_* RPC that checks
 * current_user_is_admin() on the server and raises for anyone else; the client-side admin check
 * only decides whether to draw the entry row. Keys live under `admin` (user-scoped: dropped when
 * the account changes, never snapshotted to the device).
 */

export const LIVE_REFRESH_MS = 15_000
/** The Live tab's charts: once a minute is as often as a new online sample exists. */
export const TRAFFIC_REFRESH_MS = 60_000

export function adminCheckKey(userId: string): string {
  return queryKey('admin', userId, 'isAdmin')
}

/** Whether the signed-in viewer is an admin (`checked` once the server has answered). False for guests and on error. */
export function useIsAdmin(opts?: { enabled?: boolean }): { isAdmin: boolean; checked: boolean } {
  const { userId } = useSession()
  const { data, error } = useQuery<boolean>(
    userId ? adminCheckKey(userId) : null,
    async () => {
      const { data, error } = await supabase.rpc('current_user_is_admin')
      if (error) throw error
      return data === true
    },
    { staleMs: STALE.adminCheck, enabled: (opts?.enabled ?? true) && !!userId },
  )
  return { isAdmin: data === true, checked: data !== undefined || !!error || !userId }
}

async function rpcJson<T>(fn: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await fn
  if (error) throw error
  return data as T
}

export function useMetricsOverview(range: { from: string; to: string }, opts?: { enabled?: boolean }): QueryResult<MetricsOverview> {
  const { userId } = useSession()
  return useQuery<MetricsOverview>(
    userId ? queryKey('admin', userId, 'overview', range.from, range.to) : null,
    () => rpcJson(supabase.rpc('admin_metrics_overview', { p_from: range.from, p_to: range.to })),
    { staleMs: STALE.metrics, enabled: opts?.enabled ?? true, keepPreviousData: true },
  )
}

/** Outside link-outs, shares, feed filters, Scorekeeper matches and the guest funnel, for the same range as the overview. */
export function useMetricsEvents(range: { from: string; to: string }, opts?: { enabled?: boolean }): QueryResult<MetricsEvents> {
  const { userId } = useSession()
  return useQuery<MetricsEvents>(
    userId ? queryKey('admin', userId, 'events', range.from, range.to) : null,
    () => rpcJson(supabase.rpc('admin_metrics_events', { p_from: range.from, p_to: range.to })),
    { staleMs: STALE.metrics, enabled: opts?.enabled ?? true, keepPreviousData: true },
  )
}

/** Search terms searched on 3+ devices in the range, and those that most often found nothing (#574). */
export function useSearchTerms(range: { from: string; to: string }, opts?: { enabled?: boolean }): QueryResult<SearchTermsMetrics> {
  const { userId } = useSession()
  return useQuery<SearchTermsMetrics>(
    userId ? queryKey('admin', userId, 'search', range.from, range.to) : null,
    () => rpcJson(supabase.rpc('admin_search_terms', { p_from: range.from, p_to: range.to })),
    { staleMs: STALE.metrics, enabled: opts?.enabled ?? true, keepPreviousData: true },
  )
}

/** Online now, refetched every 15 s while `enabled` (the Live tab is on screen) and the app is in front. */
export function useOnlineNow(opts?: { enabled?: boolean }): QueryResult<OnlineNow> {
  const { userId } = useSession()
  const enabled = opts?.enabled ?? true
  const result = useQuery<OnlineNow>(
    userId ? queryKey('admin', userId, 'online') : null,
    () => rpcJson(supabase.rpc('admin_online_now')),
    { staleMs: STALE.metricsLive, enabled },
  )
  const { refetch } = result
  useEffect(() => {
    if (!enabled) return
    const tick = () => {
      if (AppState.currentState === 'active' || AppState.currentState === undefined) void refetch()
    }
    const timer = setInterval(tick, LIVE_REFRESH_MS)
    return () => clearInterval(timer)
  }, [enabled, refetch])
  return result
}

/** People online and visits across the last `minutes`, refetched every minute while `enabled` and the app is in front. */
export function useTrafficSeries(minutes: number, opts?: { enabled?: boolean }): QueryResult<TrafficSeries> {
  const { userId } = useSession()
  const enabled = opts?.enabled ?? true
  const result = useQuery<TrafficSeries>(
    userId ? queryKey('admin', userId, 'traffic', minutes) : null,
    () => rpcJson(supabase.rpc('admin_traffic_series', { p_minutes: minutes })),
    { staleMs: STALE.metrics, enabled, keepPreviousData: true },
  )
  const { refetch } = result
  useEffect(() => {
    if (!enabled) return
    const tick = () => {
      if (AppState.currentState === 'active' || AppState.currentState === undefined) void refetch()
    }
    const timer = setInterval(tick, TRAFFIC_REFRESH_MS)
    return () => clearInterval(timer)
  }, [enabled, refetch])
  return result
}

export function useRetention(opts?: { enabled?: boolean }): QueryResult<RetentionReport> {
  const { userId } = useSession()
  return useQuery<RetentionReport>(
    userId ? queryKey('admin', userId, 'retention') : null,
    () => rpcJson(supabase.rpc('admin_retention', { p_weeks: 12 })),
    { staleMs: STALE.metrics, enabled: opts?.enabled ?? true },
  )
}

export const ADMIN_USERS_PAGE = 50

export function useAdminUsers(search: string, sort: AdminUserSort, pages: number, opts?: { enabled?: boolean }): QueryResult<AdminUsersPage> {
  const { userId } = useSession()
  const q = search.trim()
  return useQuery<AdminUsersPage>(
    userId ? queryKey('admin', userId, 'users', sort, pages, q) : null,
    () => rpcJson(supabase.rpc('admin_users', { p_search: q, p_sort: sort, p_limit: ADMIN_USERS_PAGE * pages, p_offset: 0 })),
    { staleMs: STALE.metrics, enabled: opts?.enabled ?? true, keepPreviousData: true },
  )
}

export function useAdminUserActivity(personId: string | undefined): QueryResult<AdminUserActivity | null> {
  const { userId } = useSession()
  return useQuery<AdminUserActivity | null>(
    userId && personId ? queryKey('admin', userId, 'person', personId) : null,
    () => rpcJson(supabase.rpc('admin_user_activity', { p_user: personId as string })),
    { staleMs: STALE.metrics },
  )
}

/** Reports (#243): open ones oldest first, or every report with `status = 'all'`. */
export function useAdminReports(status: 'open' | 'all', opts?: { enabled?: boolean }): QueryResult<AdminReport[]> {
  const { userId } = useSession()
  return useQuery<AdminReport[]>(
    userId ? queryKey('admin', userId, 'reports', status) : null,
    () => rpcJson(supabase.rpc('admin_reports', { p_status: status })),
    { staleMs: STALE.metrics, enabled: opts?.enabled ?? true, keepPreviousData: true },
  )
}

/** Dismiss / Warn / Suspend a report; refreshes the lists after. */
export function useResolveReport() {
  const { userId } = useSession()
  return useMutation(
    async (vars: { id: string; action: ReportAction; note?: string }) => {
      const { error } = await supabase.rpc('admin_resolve_report', { p_id: vars.id, p_action: vars.action, p_note: vars.note || undefined })
      if (error) throw error
    },
    { onSuccess: () => { if (userId) invalidate(queryKey('admin', userId, 'reports')) } },
  )
}
