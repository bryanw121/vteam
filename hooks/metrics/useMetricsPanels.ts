import { useEffect, useMemo, useState } from 'react'
import { ADMIN_USERS_PAGE, useAdminReports, useAdminUsers, useMetricsEvents, useMetricsOverview, useOnlineNow, useResolveReport, useRetention, useSearchTerms, useTrafficSeries } from '../useAdminMetrics'
import { useRefundMetrics } from '../useRefundMetrics'
import { useUrlParam } from '../useUrlParam'
import { toast } from '../../lib/toast'
import { metricsRange, trafficSpan } from '../../utils/metrics'
import { VIEW } from '../../utils/urlViews'
import type {
  AdminReport, LiveView, OverviewView, PeopleView, RefundsView, ReportAction, ReportsView, RetentionView, SearchView,
} from '../../types'

/**
 * What each Admin metrics tab shows and does (refactor 11/12): one hook per tab, called by the
 * screen while that tab is open, so a closed tab reads nothing. The panels in `components/metrics`
 * only draw what these return.
 */

/** Overview: the headline numbers, and the part-3 events, whose cards wait for them without holding up the rest. */
export function useOverviewPanel(): OverviewView {
  const [days, setDays] = useUrlParam('range', VIEW.metrics.range)
  const range = useMemo(() => metricsRange(days), [days])
  const { data, isLoading, error, refetch } = useMetricsOverview(range)
  const events = useMetricsEvents(range)
  return { data, events: events.data ?? null, isLoading, failed: !!error, onRetry: () => void refetch({ force: true }), days, onDays: setDays }
}

/** Live: who is online (every 15 s) and the charts (every minute). */
export function useLivePanel(): LiveView {
  const { data, isLoading, error, refetch } = useOnlineNow()
  const [spanKey, setSpanKey] = useUrlParam('span', VIEW.metrics.span)
  const traffic = useTrafficSeries(trafficSpan(spanKey).minutes)
  return {
    data, isLoading, failed: !!error, onRetry: () => void refetch({ force: true }),
    series: traffic.data, seriesFailed: !!traffic.error, spanKey, onSpan: setSpanKey,
  }
}

/** People: search (once typing pauses), sort and 50 more at a time. */
export function usePeoplePanel(): PeopleView {
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  // The sort is in the URL; the search isn't (names and emails stay out of addresses and server logs).
  const [sort, setSort] = useUrlParam('sort', VIEW.metrics.sort)
  const [pages, setPages] = useState(1)

  // Search once typing pauses.
  useEffect(() => {
    const t = setTimeout(() => { setSearch(input); setPages(1) }, 300)
    return () => clearTimeout(t)
  }, [input])

  const { data, isLoading, isFetching, error, refetch } = useAdminUsers(search, sort, pages)
  return {
    data, isLoading, isFetching, failed: !!error, onRetry: () => void refetch({ force: true }),
    input, onInput: setInput, searching: !!search,
    sort, onSort: next => { setSort(next); setPages(1) },
    pageSize: ADMIN_USERS_PAGE, onMore: () => setPages(p => p + 1),
  }
}

export function useRetentionPanel(): RetentionView {
  const { data, isLoading, error, refetch } = useRetention()
  return { data, isLoading, failed: !!error, onRetry: () => void refetch({ force: true }) }
}

/** Search: terms and filter changes, drawn once both are here. */
export function useSearchPanel(): SearchView {
  const [days, setDays] = useUrlParam('range', VIEW.metrics.range)
  const range = useMemo(() => metricsRange(days), [days])
  const terms = useSearchTerms(range)
  const events = useMetricsEvents(range)
  return {
    terms: terms.data, events: events.data, isLoading: terms.isLoading || events.isLoading, failed: !!(terms.error || events.error),
    onRetry: () => { void terms.refetch({ force: true }); void events.refetch({ force: true }) },
    days, onDays: setDays,
  }
}

export function useRefundsPanel(): RefundsView {
  const [days, setDays] = useUrlParam('range', VIEW.metrics.range)
  const range = useMemo(() => metricsRange(days), [days])
  const { data, isLoading, error, refetch } = useRefundMetrics(range)
  return { data, isLoading, failed: !!error, onRetry: () => void refetch({ force: true }), days, onDays: setDays }
}

/** Reports: open or all, and Dismiss / Warn / Suspend. */
export function useReportsPanel(): ReportsView {
  const [status, setStatus] = useState<'open' | 'all'>('open')
  const { data, isLoading, error, refetch } = useAdminReports(status)
  const resolve = useResolveReport()

  const act = async (r: AdminReport, action: ReportAction) => {
    const ok = await resolve.mutate({ id: r.id, action })
    if (ok === undefined && resolve.error) toast.error("Couldn't update the report", resolve.error)
    else toast.show({ message: action === 'dismiss' ? 'Report dismissed' : action === 'warn' ? 'Warning sent' : 'Marked suspended', variant: 'success' })
  }
  return { data, isLoading, failed: !!error, onRetry: () => void refetch({ force: true }), status, onStatus: setStatus, onAct: (r, action) => void act(r, action) }
}
