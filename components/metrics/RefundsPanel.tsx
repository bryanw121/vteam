import { useMemo } from 'react'
import { View } from 'react-native'
import { Text } from '../ui/Text'
import { Chip, ScreenState } from '../ui'
import { theme } from '../../constants'
import { useRefundMetrics } from '../../hooks/useRefundMetrics'
import { metricsRange, percentOf } from '../../utils/metrics'
import { hoursLabel, REFUND_TIMING_LABELS } from '../../utils/refundMetrics'
import { formatCents } from '../../utils/price'
import type { MetricsRangeDays, RefundMetrics } from '../../types'
import { CountRows, MetricCard, PersonRow, StatCard } from './MetricBits'
import { metricsStyles as s } from './metricsStyles'
import { useUrlParam } from '../../hooks/useUrlParam'
import { VIEW } from '../../utils/urlViews'

type Props = { onOpenPerson: (id: string) => void }

const RANGES: MetricsRangeDays[] = [7, 30, 90]

/**
 * Metrics → Refunds (#454): paying players who left asking for something back (money or an open
 * play credit), how early, what it came to, and which hosts refunded and how fast they answered.
 */
export function RefundsPanel({ onOpenPerson }: Props) {
  const [days, setDays] = useUrlParam('range', VIEW.metrics.range)
  const range = useMemo(() => metricsRange(days), [days])
  const { data, isLoading, error, refetch } = useRefundMetrics(range)
  return (
    <View style={s.stack}>
      <View style={s.chips} role="radiogroup" aria-label="Range">
        {RANGES.map(d => (
          <Chip key={d} label={`${d} days`} active={d === days} role="radio" size="touch" onPress={() => setDays(d)} testID={`metrics-range-${d}`} />
        ))}
      </View>
      <ScreenState loading={isLoading} ready={!!data} error={error ? 'Could not load refunds.' : null} onRetry={() => void refetch({ force: true })}>
        {data ? <Refunds data={data} onOpenPerson={onOpenPerson} /> : null}
      </ScreenState>
    </View>
  )
}

function Refunds({ data, onOpenPerson }: { data: RefundMetrics; onOpenPerson: (id: string) => void }) {
  const most = Math.max(1, ...data.by_when.map(b => b.n))
  const squarespaceShare = percentOf(data.refunded_in_squarespace, data.refunded)
  return (
    <View style={s.stack}>
      <View style={s.grid2}>
        <StatCard testID="refunds-asks" label="Asked for something back" value={String(data.asks)}
          sub={`${data.money_asks} money · ${data.credit_leaves} credit · ${data.askers} ${data.askers === 1 ? 'player' : 'players'}`} />
        <StatCard testID="refunds-refunded" label="Refunded" value={formatCents(data.refunded_cents)}
          sub={`${data.refunded} ${data.refunded === 1 ? 'refund' : 'refunds'}${squarespaceShare !== null ? ` · ${squarespaceShare}% seen in Squarespace` : ''}`} />
        <StatCard testID="refunds-asked-cents" label="Money asked for" value={formatCents(data.asked_cents)}
          sub={data.open ? `${data.open} still open · ${formatCents(data.open_cents)}` : 'None open'} />
        <StatCard testID="refunds-before" label="Median time before the game" value={hoursLabel(data.median_hours_before)}
          sub={`Hosts answer in ${hoursLabel(data.median_hours_to_answer)}`} />
      </View>

      <MetricCard title="When they asked" testID="refunds-when">
        <View style={{ gap: 6 }}>
          {data.by_when.map(b => (
            <View key={b.bucket} style={{ minHeight: 28, justifyContent: 'center', paddingHorizontal: theme.spacing.sm }}>
              <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.max((b.n / most) * 100, b.n ? 8 : 0)}%`, borderRadius: 6, backgroundColor: theme.colors.primarySoft }} />
              <Text style={[s.label, { color: theme.colors.text }]}>{`${REFUND_TIMING_LABELS[b.bucket]} · ${b.n}`}</Text>
            </View>
          ))}
        </View>
      </MetricCard>

      <MetricCard title="What happened">
        <CountRows rows={[
          { label: 'Open play credits (left 24 h+ early)', value: data.credit_leaves },
          { label: 'Credits worth (at the price then)', value: formatCents(data.credited_cents) },
          { label: 'Credits hosts gave instead of money', value: data.credits_given_by_hosts },
          { label: 'Credits used to join', value: data.credits_used },
          { label: 'Requests declined', value: data.declined },
          { label: 'Tournament requests', value: data.tournament_asks },
          { label: 'Asked inside 24 hours', value: data.late_asks },
        ]} />
      </MetricCard>

      <MetricCard title="Who asks" aside="Most first" testID="refunds-askers">
        {data.top_askers.length === 0 ? <Text style={s.note}>Nobody yet.</Text> : data.top_askers.map((p, i) => (
          <PersonRow key={p.user_id} person={p} first={i === 0} onPress={() => onOpenPerson(p.user_id)}
            meta={`${p.money} money · ${p.credits} credit · ${hoursLabel(p.median_hours_before)} before`} value={formatCents(p.cents)} />
        ))}
      </MetricCard>

      <MetricCard title="Who refunds" aside="Hosts" testID="refunds-hosts">
        {data.top_refunders.length === 0 ? <Text style={s.note}>No refunds yet.</Text> : data.top_refunders.map((p, i) => (
          <PersonRow key={p.user_id} person={p} first={i === 0} onPress={() => onOpenPerson(p.user_id)}
            meta={`${p.refunds} refunded · ${p.credited} credit · ${p.declined} declined · answers in ${hoursLabel(p.median_hours_to_answer)}`} value={formatCents(p.cents)} />
        ))}
      </MetricCard>
      <Text style={s.note}>Refunds made in Squarespace count once a store's key can read Transactions. Test accounts are left out.</Text>
    </View>
  )
}
