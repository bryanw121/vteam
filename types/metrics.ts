/**
 * Admin usage metrics (Profile → Admin metrics). Shapes of the jsonb the admin_* functions
 * return (supabase/migrations/20261111120000_admin_metrics.sql); the generated types only say
 * `Json`, so hooks cast to these.
 */

export type MetricsTab = 'overview' | 'live' | 'people' | 'retention' | 'search' | 'refunds' | 'reports'

export type MetricsRangeDays = 7 | 30 | 90

/** How far back the Live tab's charts look. */
export type TrafficSpan = '1h' | '3h' | '12h' | '1d' | '3d' | '1w' | '30d'

/** admin_traffic_series(): people online and visits in even buckets across a span. */
export type TrafficPoint = {
  at: string
  /** Most people online at once in the bucket; null when no sample was taken (server asleep, or before sampling began). */
  online: number | null
  online_avg: number | null
  visits: number
  guest_visits: number
}

export type TrafficSeries = {
  from: string
  to: string
  minutes: number
  bucket_seconds: number
  points: TrafficPoint[]
  totals: {
    visits: number
    guest_visits: number
    visitors: number
    guest_visitors: number
    signed_in_visitors: number
    /** People who only ever stayed under a minute and did nothing (link previews, crawlers, tap and close); not in `visitors`. Missing before Dec 6 2026. */
    quick_visitors?: number
    screen_views: number
    peak: { online: number; at: string } | null
  }
}

export type MetricsPlatform = 'ios' | 'android' | 'web'

export type MetricsDay = {
  day: string
  active: number
  peak: number | null
  peak_at: string | null
}

export type MetricsScreenCount = { screen: string; views: number; people: number }

export type MetricsOverview = {
  from: string
  to: string
  online: { now: number; signed_in: number; guests: number }
  dau_avg: number | null
  dau_avg_prev: number | null
  wau: number
  wau_prev: number
  mau: number
  /** People seen in the last 30 days who only stayed under a minute and did nothing; not in `mau`. Missing before Dec 6 2026. */
  quick_visitors?: number
  accounts: number
  signups: number
  signups_from_guests: number
  sessions: number
  median_session_s: number | null
  daily: MetricsDay[]
  platforms: Partial<Record<MetricsPlatform, number>>
  versions: { newest: string | null; behind: number }
  top_screens: MetricsScreenCount[]
  actions: {
    rsvps: number
    hosted: number
    messages: number
    kudos: number
    friend_requests: number
    clubs_joined: number
    outside_links: number
  }
  funnel: { feed: number; event: number; rsvp: number }
}

export type MetricsPersonBrief = {
  user_id: string
  username: string
  first_name: string | null
  last_name: string | null
  avatar_url: string | null
}

export type OnlinePerson = MetricsPersonBrief & {
  screen: string | null
  platform: MetricsPlatform
  app_version: string | null
  started_at: string
}

export type OnlineNow = {
  at: string
  online: number
  signed_in: number
  guests: number
  by_platform: Partial<Record<MetricsPlatform, number>>
  by_screen: { screen: string; people: number }[]
  last_hour: { at: string; online: number }[]
  today_peak: { peak: number; at: string } | null
  people: OnlinePerson[]
  guest_screens: string[]
  guest_platforms: MetricsPlatform[]
}

export type RetentionCohort = {
  week: string
  size: number
  w1: number | null
  w2: number | null
  w4: number | null
  w8: number | null
}

export type RetentionReport = {
  cohorts: RetentionCohort[]
  guest_devices: number
  guest_converted: number
}

export type AdminUserSort = 'last_seen' | 'active' | 'newest'

export type AdminUserRow = {
  id: string
  username: string
  first_name: string | null
  last_name: string | null
  avatar_url: string | null
  created_at: string | null
  last_seen: string | null
  online: boolean
  platform: MetricsPlatform | null
  app_version: string | null
  sessions_30d: number
  old_build: boolean
}

export type AdminUsersPage = {
  total: number
  active_30d: number
  rows: AdminUserRow[]
}

export type AdminSession = {
  id: string
  started_at: string
  last_seen: string
  platform: MetricsPlatform
  app_version: string | null
  screens: string[]
}

export type AdminUserActivity = {
  id: string
  username: string
  first_name: string | null
  last_name: string | null
  avatar_url: string | null
  created_at: string | null
  first_seen_as_guest: string | null
  platforms: MetricsPlatform[]
  last_seen: string | null
  online: boolean
  screen: string | null
  platform: MetricsPlatform | null
  app_version: string | null
  sessions_30d: number
  median_session_s: number | null
  days: { day: string; minutes: number }[]
  rsvps: number
  hosted: number
  kudos_given: number
  recent: AdminSession[]
}

/** admin_metrics_events: what the part-3 client events add to Overview. */
export type MetricsEvents = {
  from: string
  to: string
  outside_links: {
    taps: number
    people: number
    by_kind: Partial<Record<'session' | 'league' | 'tournament' | 'court' | 'unknown', number>>
    top_orgs: { org: string; taps: number; people: number }[]
  }
  shares: { taps: number; people: number; by_method: Partial<Record<'share_sheet' | 'web_share' | 'copy_link' | 'unknown', number>> }
  filters: { filter: string; surface: string; times: number; people: number }[]
  scorekeeper: { started: number; finished: number; people: number }
  guest_funnel: { guests: number; signed_in: number; rsvped: number }
}

/** When before the game a paying player left asking for something back (#454). */
export type RefundTiming = 'week' | 'days' | 'day' | 'hours' | 'after'

export type RefundAsker = MetricsPersonBrief & {
  asks: number
  money: number
  credits: number
  cents: number
  median_hours_before: number | null
}

export type RefundHost = MetricsPersonBrief & {
  refunds: number
  cents: number
  in_squarespace: number
  credited: number
  declined: number
  median_hours_to_answer: number | null
}

/** admin_refund_metrics(from, to): refunds and credits for paid games. */
export type RefundMetrics = {
  asks: number
  money_asks: number
  credit_leaves: number
  tournament_asks: number
  late_asks: number
  askers: number
  asked_cents: number
  credited_cents: number
  open: number
  open_cents: number
  refunded: number
  refunded_cents: number
  refunded_in_squarespace: number
  credits_given_by_hosts: number
  declined: number
  credits_used: number
  median_hours_before: number | null
  median_hours_to_answer: number | null
  by_when: { bucket: RefundTiming; n: number }[]
  top_askers: RefundAsker[]
  top_refunders: RefundHost[]
}

/** One search term (#574): only terms searched on `min_devices`+ devices are ever returned. */
export type SearchTermRow = { term: string; searches: number; devices: number; empty: number }
export type SearchTermsMetrics = {
  min_devices: number
  /** Every search with words in the range, including terms too rare to show. */
  searches: number
  terms: SearchTermRow[]
  no_results: SearchTermRow[]
}

/** What a metrics tab's hook hands its panel (hooks/metrics/useMetricsPanels, refactor 11/12). */
type PanelRead = { isLoading: boolean; failed: boolean; onRetry: () => void }
type PanelRange = { days: MetricsRangeDays; onDays: (days: MetricsRangeDays) => void }

export type OverviewView = PanelRead & PanelRange & { data: MetricsOverview | undefined; events: MetricsEvents | null }
export type LiveView = PanelRead & {
  data: OnlineNow | undefined
  series: TrafficSeries | undefined
  seriesFailed: boolean
  spanKey: TrafficSpan
  onSpan: (span: TrafficSpan) => void
}
export type PeopleView = PanelRead & {
  data: AdminUsersPage | undefined
  isFetching: boolean
  /** The search box, and whether a search is in force (typing has paused). */
  input: string
  onInput: (text: string) => void
  searching: boolean
  sort: AdminUserSort
  onSort: (sort: AdminUserSort) => void
  pageSize: number
  onMore: () => void
}
export type RetentionView = PanelRead & { data: RetentionReport | undefined }
export type SearchView = PanelRead & PanelRange & { terms: SearchTermsMetrics | undefined; events: MetricsEvents | undefined }
export type RefundsView = PanelRead & PanelRange & { data: RefundMetrics | undefined }

type OpenPerson = { onOpenPerson: (id: string) => void }
export type OverviewPanelProps = OverviewView & { onOpenLive: () => void }
export type LivePanelProps = LiveView & OpenPerson
export type PeoplePanelProps = PeopleView & OpenPerson
export type RefundsPanelProps = RefundsView & OpenPerson
