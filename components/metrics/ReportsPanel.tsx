import { Pressable, View } from 'react-native'
import { Text } from '../ui/Text'
import { Chip, ScreenState } from '../ui'
import { Button } from '../Button'
import { theme } from '../../constants'
import { REPORT_CONTEXT_LABELS, REPORT_REASON_LABELS } from '../../constants/reports'
import { reportDueLabel } from '../../utils/reports'
import { MetricCard } from './MetricBits'
import { metricsStyles as s } from './metricsStyles'
import type { AdminReport, ReportsPanelProps } from '../../types'
import { cityDateTime } from '../../utils/cityTime'

const STATUS_LABEL: Record<AdminReport['status'], string> = { open: 'Open', dismissed: 'Dismissed', warned: 'Warned', suspended: 'Suspended' }

/** Admin metrics → Reports (#243): open reports oldest first, with Dismiss / Warn / Suspend. */
export function ReportsPanel({ data, isLoading, failed, onRetry, status, onStatus, onAct, onOpenProfile }: ReportsPanelProps) {
  return (
    <View style={s.stack}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <Chip label="Open" active={status === 'open'} onPress={() => onStatus('open')} testID="reports-filter-open" />
        <Chip label="All" active={status === 'all'} onPress={() => onStatus('all')} testID="reports-filter-all" />
      </View>
      <ScreenState loading={isLoading} ready={!!data} error={failed ? 'Could not load reports.' : null} onRetry={onRetry}>
        {data && data.length === 0 ? (
          <MetricCard><Text style={s.note}>{status === 'open' ? 'No open reports.' : 'No reports yet.'}</Text></MetricCard>
        ) : null}
        {(data ?? []).map(r => (
          <MetricCard
            key={r.id}
            title={REPORT_REASON_LABELS[r.reason] ?? r.reason}
            aside={r.status === 'open' ? reportDueLabel(r.created_at) : STATUS_LABEL[r.status]}
            highlight={r.status === 'open'}
            testID={`report-${r.id}`}
          >
            <Pressable onPress={() => onOpenProfile(r.target_id)} accessibilityRole="link">
              <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.primaryText }}>
                {`${r.target_name ?? r.target_username ?? 'Player'}${r.target_username ? ` (@${r.target_username})` : ''}`}
              </Text>
            </Pressable>
            <Text style={s.note}>
              {`${REPORT_CONTEXT_LABELS[r.context_kind]} · reported by ${r.reporter_username ? `@${r.reporter_username}` : 'a deleted account'} · ${cityDateTime(new Date(r.created_at), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}
              {r.target_open_reports > 1 ? ` · ${r.target_open_reports} open reports on this person` : ''}
            </Text>
            {r.context_snapshot ? (
              <View style={{ borderLeftWidth: 3, borderLeftColor: theme.colors.border, paddingLeft: theme.spacing.sm }}>
                <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.text }}>{r.context_snapshot}</Text>
              </View>
            ) : null}
            {r.details ? <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.sm, color: theme.colors.text }}>{`"${r.details}"`}</Text> : null}
            {r.status === 'open' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
                <Button label="Dismiss" variant="secondary" size="sm" fullWidth={false} needsConnection="dim" onPress={() => onAct(r, 'dismiss')} testID={`report-dismiss-${r.id}`} />
                <Button label="Warn" variant="secondary" size="sm" fullWidth={false} needsConnection="dim" onPress={() => onAct(r, 'warn')} testID={`report-warn-${r.id}`} />
                <Button label="Suspend" variant="danger" size="sm" fullWidth={false} needsConnection="dim" onPress={() => onAct(r, 'suspend')} testID={`report-suspend-${r.id}`} />
              </View>
            ) : r.resolution_note ? <Text style={s.note}>{r.resolution_note}</Text> : null}
          </MetricCard>
        ))}
      </ScreenState>
    </View>
  )
}
