import { useMemo } from 'react'
import { View } from 'react-native'
import { Text } from '../ui/Text'
import { Chip, ScreenState } from '../ui'
import { theme } from '../../constants'
import { useMetricsEvents, useSearchTerms } from '../../hooks/useAdminMetrics'
import { feedFilterLabel, metricsRange, percentOf } from '../../utils/metrics'
import type { MetricsRangeDays, SearchTermRow } from '../../types'
import { CountRows, MetricCard, StatCard } from './MetricBits'
import { metricsStyles as s } from './metricsStyles'
import { useUrlParam } from '../../hooks/useUrlParam'
import { VIEW } from '../../utils/urlViews'

const RANGES: MetricsRangeDays[] = [7, 30, 90]

/**
 * Metrics → Search (#574): what people type into search and which feed filters they pick. Terms
 * come from admin_search_terms, which only returns words searched on 3+ devices, so one person
 * typing someone's name never shows here; filters are the feed_filter_changed counts.
 */
export function SearchPanel() {
  const [days, setDays] = useUrlParam('range', VIEW.metrics.range)
  const range = useMemo(() => metricsRange(days), [days])
  const terms = useSearchTerms(range)
  const events = useMetricsEvents(range)
  return (
    <View style={s.stack}>
      <View style={s.chips} role="radiogroup" aria-label="Range">
        {RANGES.map(d => (
          <Chip key={d} label={`${d} days`} active={d === days} role="radio" size="touch" onPress={() => setDays(d)} testID={`metrics-range-${d}`} />
        ))}
      </View>
      <ScreenState
        loading={terms.isLoading || events.isLoading}
        ready={!!terms.data && !!events.data}
        error={terms.error || events.error ? 'Could not load search and filters.' : null}
        onRetry={() => { void terms.refetch({ force: true }); void events.refetch({ force: true }) }}
      >
        {terms.data && events.data ? (
          <View style={s.stack}>
            <View style={s.grid2}>
              <StatCard testID="search-searches" label="Searches with words" value={terms.data.searches.toLocaleString('en-US')}
                sub={`Terms show once ${terms.data.min_devices}+ devices searched them`} />
              <StatCard testID="search-filters" label="Filter changes" value={events.data.filters.reduce((n, f) => n + f.times, 0).toLocaleString('en-US')}
                sub={`${events.data.filters.length} different filter${events.data.filters.length === 1 ? '' : 's'}`} />
            </View>
            <MetricCard title="Top searches" testID="search-terms">
              <TermRows rows={terms.data.terms} empty="No term searched on enough devices yet." />
            </MetricCard>
            <MetricCard title="Searches that found nothing" testID="search-no-results">
              <Text style={[s.note, { marginBottom: theme.spacing.xs }]}>What people looked for and didn't find: ideas for what to add.</Text>
              <TermRows rows={terms.data.no_results} empty="Nothing yet." />
            </MetricCard>
            <MetricCard title="Feed filters picked" testID="search-filter-rows">
              {events.data.filters.length
                ? <CountRows rows={events.data.filters.map(f => ({ label: feedFilterLabel(f.filter, f.surface), value: `${f.times} · ${f.people} ${f.people === 1 ? 'person' : 'people'}` }))} />
                : <Text style={s.note}>No filter changes in this range.</Text>}
            </MetricCard>
          </View>
        ) : null}
      </ScreenState>
    </View>
  )
}

function TermRows({ rows, empty }: { rows: SearchTermRow[]; empty: string }) {
  if (!rows.length) return <Text style={s.note}>{empty}</Text>
  return (
    <CountRows rows={rows.map(r => {
      const none = percentOf(r.empty, r.searches)
      return { label: r.term, value: `${r.searches} · ${r.devices} devices${none ? ` · ${none}% nothing` : ''}` }
    })} />
  )
}
