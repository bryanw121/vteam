import { ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Text } from '../../../../../components/ui/Text'
import { EmptyState, KeyboardSpace, ScreenContainer, Spinner } from '../../../../../components/ui'
import { MetricsTabs } from '../../../../../components/metrics/MetricsTabs'
import { ReportsPanel } from '../../../../../components/metrics/ReportsPanel'
import { RefundsPanel } from '../../../../../components/metrics/RefundsPanel'
import { SearchPanel } from '../../../../../components/metrics/SearchPanel'
import { OverviewPanel } from '../../../../../components/metrics/OverviewPanel'
import { LivePanel } from '../../../../../components/metrics/LivePanel'
import { PeoplePanel } from '../../../../../components/metrics/PeoplePanel'
import { RetentionPanel } from '../../../../../components/metrics/RetentionPanel'
import {
  useLivePanel, useOverviewPanel, usePeoplePanel, useRefundsPanel, useReportsPanel, useRetentionPanel, useSearchPanel,
} from '../../../../../hooks/metrics/useMetricsPanels'
import { useIsAdmin } from '../../../../../hooks/useAdminMetrics'
import { useTabsShell } from '../../../../../contexts/tabs'
import { shared, theme } from '../../../../../constants'
import { routes } from '../../../../../utils/routes'
import type { LivePanelProps, MetricsTab, OverviewPanelProps, ReportsPanelProps } from '../../../../../types'
import { useUrlParam } from '../../../../../hooks/useUrlParam'
import { VIEW } from '../../../../../utils/urlViews'
import { APP_NAME } from '../../../../../constants/copy'
import { openPage } from '../../../../../lib/openPage'

// Each tab reads while it is open and not before: its hook runs in a component that is mounted
// only then, and the panel draws what it returns.
type OpenPerson = Pick<LivePanelProps, 'onOpenPerson'>
const OverviewTab = (p: Pick<OverviewPanelProps, 'onOpenLive'>) => <OverviewPanel {...useOverviewPanel()} {...p} />
const LiveTab = (p: OpenPerson) => <LivePanel {...useLivePanel()} {...p} />
const PeopleTab = (p: OpenPerson) => <PeoplePanel {...usePeoplePanel()} {...p} />
const RetentionTab = () => <RetentionPanel {...useRetentionPanel()} />
const SearchTab = () => <SearchPanel {...useSearchPanel()} />
const RefundsTab = (p: OpenPerson) => <RefundsPanel {...useRefundsPanel()} {...p} />
const ReportsTab = (p: Pick<ReportsPanelProps, 'onOpenProfile'>) => <ReportsPanel {...useReportsPanel()} {...p} />

/**
 * Profile → Admin metrics (#232 design, part 2): Overview · Live · People · Retention. Every
 * number comes from an admin_* function that refuses anyone not in app_admins; the check here
 * only decides what to draw.
 */
export default function AdminMetricsScreen() {
  const router = useRouter()
  const { tabBarHeight } = useTabsShell()
  const [tab, setTab] = useUrlParam('tab', VIEW.metrics.tab)
  const { isAdmin, checked } = useIsAdmin()

  const changeTab = (next: MetricsTab) => setTab(next)
  const openPerson = (id: string) => router.push(routes.metricsPerson(id))

  return (
    <View style={shared.screen}>
      <KeyboardSpace>
        <ScrollView
          contentContainerStyle={[shared.scrollContentSubpage, { paddingBottom: tabBarHeight + theme.spacing.xl }]}
          automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        >
          <ScreenContainer>
            {!checked ? (
              <View style={shared.screenStateCenter}><Spinner label="Checking access" /></View>
            ) : !isAdmin ? (
              <EmptyState icon="lock-closed-outline" title="Admins only" body={`Usage metrics are only available to ${APP_NAME} admins.`} />
            ) : (
              <View style={{ gap: theme.spacing.md }}>
                <Text style={[shared.caption, { marginTop: -theme.spacing.xs }]}>Admins only · America/Chicago days</Text>
                <MetricsTabs active={tab} onChange={changeTab} />
                {tab === 'overview' && <OverviewTab onOpenLive={() => changeTab('live')} />}
                {tab === 'live' && <LiveTab onOpenPerson={openPerson} />}
                {tab === 'people' && <PeopleTab onOpenPerson={openPerson} />}
                {tab === 'retention' && <RetentionTab />}
                {tab === 'search' && <SearchTab />}
                {tab === 'refunds' && <RefundsTab onOpenPerson={openPerson} />}
                {tab === 'reports' && <ReportsTab onOpenProfile={id => openPage(router, routes.profileOf(id))} />}
              </View>
            )}
          </ScreenContainer>
        </ScrollView>
      </KeyboardSpace>
    </View>
  )
}
