/**
 * Admin usage metrics (Profile → Admin metrics) for the mocked captures: the signed-in viewer is
 * an admin here, and the admin_* RPCs answer this sample data. Deterministic for a given "now",
 * so before and after captures match. Never real people: the fixture players from people.mjs.
 */
import { PEOPLE } from './people.mjs'
import { TIME_ZONE } from './time.mjs'

const MIN = 60_000
const DAY = 86_400_000

const dayKey = ms => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
const iso = ms => new Date(ms).toISOString()
const person = p => ({ username: p.username, first_name: p.first_name, last_name: p.last_name, avatar_url: null })

// A month of daily active people with a Saturday bump; peaks follow it.
const ACTIVE = [9, 11, 8, 10, 12, 14, 17, 10, 9, 12, 11, 13, 15, 18, 11, 10, 13, 12, 14, 16, 19, 12, 11, 14, 13, 15, 17, 20, 13, 14]
const PEAK = [4, 5, 3, 4, 6, 7, 9, 4, 3, 5, 5, 6, 7, 10, 5, 4, 6, 5, 7, 8, 11, 5, 5, 7, 6, 7, 9, 12, 6, 6]

const SCREENS = ['/event/[id]', '/', '/chat', '/', '/event/[id]', '/clubs']
const PLATFORMS = ['ios', 'web', 'ios', 'android', 'ios', 'web', 'ios', 'ios', 'web', 'android', 'ios', 'web', 'ios', 'ios', 'web', 'ios']

export function metricsRpc(now) {
  const nowMs = new Date(now ?? Date.now()).getTime()

  const overview = ({ p_from, p_to }) => {
    const toMs = Date.parse(`${p_to}T12:00:00Z`)
    const fromMs = Date.parse(`${p_from}T12:00:00Z`)
    const days = Math.round((toMs - fromMs) / DAY) + 1
    const daily = Array.from({ length: days }, (_, i) => {
      const k = ACTIVE.length - days + i
      const ms = nowMs - (days - 1 - i) * DAY
      const active = ACTIVE[((k % ACTIVE.length) + ACTIVE.length) % ACTIVE.length]
      const peak = PEAK[((k % PEAK.length) + PEAK.length) % PEAK.length]
      return { day: dayKey(ms), active, peak, peak_at: iso(ms - 3 * 60 * MIN) }
    })
    const avg = Math.round((daily.reduce((n, d) => n + d.active, 0) / days) * 10) / 10
    return {
      from: p_from, to: p_to,
      online: { now: 6, signed_in: 4, guests: 2 },
      dau_avg: avg, dau_avg_prev: Math.round((avg - 2.1) * 10) / 10,
      wau: 24, wau_prev: 19, mau: 31, accounts: 34,
      signups: Math.min(7, days), signups_from_guests: 3,
      sessions: Math.round(avg * days * 1.8), median_session_s: 400,
      daily,
      platforms: { ios: 16, web: 11, android: 4 },
      versions: { newest: '1.6.0', behind: 2 },
      top_screens: [
        { screen: '/', views: 1284, people: 29 },
        { screen: '/event/[id]', views: 742, people: 22 },
        { screen: '/chat', views: 512, people: 17 },
        { screen: '/profile', views: 301, people: 21 },
        { screen: '/tournaments', views: 164, people: 12 },
      ],
      actions: { rsvps: 96, hosted: 14, messages: 388, kudos: 57, friend_requests: 12, clubs_joined: 5, outside_links: 41 },
      funnel: { feed: 29, event: 22, rsvp: 15 },
    }
  }

  const online = () => {
    const people = PEOPLE.slice(0, 4).map((p, i) => ({
      user_id: p.id, ...person(p), screen: SCREENS[i], platform: PLATFORMS[i],
      app_version: PLATFORMS[i] === 'web' ? null : i === 3 ? '1.5.2' : '1.6.0',
      started_at: iso(nowMs - [24, 12, 7, 3][i] * MIN),
    }))
    const hour = [3, 3, 2, 4, 5, 4, 4, 6, 7, 6, 5, 5, 6, 7, 8, 7, 6, 6, 5, 6, 7, 6, 6, 5, 6, 7, 6, 6, 6, 6]
    return {
      at: iso(nowMs - 8000), online: 6, signed_in: 4, guests: 2,
      by_platform: { ios: 3, web: 2, android: 1 },
      by_screen: [{ screen: '/', people: 3 }, { screen: '/event/[id]', people: 2 }, { screen: '/chat', people: 1 }],
      last_hour: hour.map((n, i) => ({ at: iso(nowMs - (hour.length - 1 - i) * 2 * MIN), online: n })),
      today_peak: { peak: 9, at: iso(nowMs - 2 * 60 * MIN) },
      people,
      guest_screens: ['/', '/event/[id]'], guest_platforms: ['web'],
    }
  }

  /** admin_traffic_series: a plausible wave of people online and visits across the asked span. */
  const traffic = body => {
    const minutes = Math.min(Math.max(Number(body?.p_minutes) || 60, 60), 43200)
    const bucket = minutes <= 60 ? 60 : minutes <= 180 ? 120 : minutes <= 720 ? 600 : minutes <= 1440 ? 1200 : minutes <= 4320 ? 3600 : minutes <= 10080 ? 7200 : 28800
    const to = Math.floor(nowMs / (bucket * 1000)) * bucket * 1000 + bucket * 1000
    const n = Math.round((minutes * 60) / bucket)
    const points = Array.from({ length: n }, (_, i) => {
      const wave = Math.sin((i / n) * Math.PI * (minutes > 1440 ? minutes / 720 : 2))
      const online = Math.max(0, Math.round(4 + 3 * wave + (i % 5 === 0 ? 1 : 0)))
      const visits = Math.max(0, Math.round((bucket / 600) * (2 + 2 * wave)) + (i % 7 === 0 ? 1 : 0))
      return { at: iso(to - (n - i) * bucket * 1000), online, online_avg: online - 0.4, visits, guest_visits: Math.floor(visits * 0.6) }
    })
    const visits = points.reduce((sum, pt) => sum + pt.visits, 0)
    const guestVisits = points.reduce((sum, pt) => sum + pt.guest_visits, 0)
    const peak = points.reduce((best, pt) => (pt.online >= best.online ? pt : best), points[0])
    return {
      from: iso(to - minutes * 60_000), to: iso(to), minutes, bucket_seconds: bucket, points,
      totals: {
        visits, guest_visits: guestVisits,
        visitors: Math.max(1, Math.round(visits * 0.45)), guest_visitors: Math.round(visits * 0.28), signed_in_visitors: Math.max(1, Math.round(visits * 0.45)) - Math.round(visits * 0.28),
        screen_views: visits * 6, peak: { online: peak.online, at: peak.at },
      },
    }
  }

  const retention = () => ({
    cohorts: [
      { week: '2026-09-14', size: 6, w1: 5, w2: 4, w4: 3, w8: 3 },
      { week: '2026-09-21', size: 4, w1: 3, w2: 2, w4: 2, w8: 1 },
      { week: '2026-10-05', size: 5, w1: 4, w2: 3, w4: 2, w8: null },
      { week: '2026-10-19', size: 3, w1: 2, w2: 1, w4: 1, w8: null },
      { week: '2026-10-26', size: 4, w1: 2, w2: 2, w4: null, w8: null },
      { week: '2026-11-02', size: 5, w1: 3, w2: null, w4: null, w8: null },
    ],
    guest_devices: 134, guest_converted: 12,
  })

  // Refunds on paid games (#454): example numbers.
  const refunds = () => ({
    asks: 14, money_asks: 5, credit_leaves: 9, tournament_asks: 1, late_asks: 3, askers: 11,
    asked_cents: 7200, credited_cents: 10800, open: 1, open_cents: 1200,
    refunded: 4, refunded_cents: 4800, refunded_in_squarespace: 3,
    credits_given_by_hosts: 1, declined: 0, credits_used: 6,
    median_hours_before: 51.5, median_hours_to_answer: 3.2,
    by_when: [
      { bucket: 'week', n: 2 }, { bucket: 'days', n: 6 }, { bucket: 'day', n: 3 }, { bucket: 'hours', n: 3 }, { bucket: 'after', n: 0 },
    ],
    top_askers: PEOPLE.slice(1, 4).map((p, i) => ({
      user_id: p.id, ...person(p), asks: 3 - i, money: i === 0 ? 1 : 0, credits: 2 - i + (i === 0 ? 0 : 1), cents: (3 - i) * 1200, median_hours_before: [30, 72, 120][i],
    })),
    top_refunders: [PEOPLE[0]].map(p => ({
      user_id: p.id, ...person(p), refunds: 4, cents: 4800, in_squarespace: 3, credited: 1, declined: 0, median_hours_to_answer: 3.2,
    })),
  })

  const lastSeenAgo = [0.2, 0.5, 1, 2, 120, 1500, 4400, null]
  const users = ({ p_search, p_sort, p_limit }) => {
    const q = (p_search ?? '').toLowerCase()
    let rows = PEOPLE.map((p, i) => {
      const ago = lastSeenAgo[i] === undefined ? (i * 900) : lastSeenAgo[i]
      const platform = ago === null ? null : PLATFORMS[i]
      return {
        id: p.id, ...person(p), created_at: iso(nowMs - (200 - p.i * 7) * DAY),
        last_seen: ago === null ? null : iso(nowMs - ago * MIN),
        online: ago !== null && ago < 1.5,
        platform, app_version: platform && platform !== 'web' ? (i === 6 ? '1.4.3' : i === 3 ? '1.5.2' : '1.6.0') : null,
        sessions_30d: ago === null ? 0 : [48, 33, 41, 19, 27, 12, 6][i] ?? Math.max(1, 20 - i),
        old_build: i === 6,
      }
    }).filter(r => !q || r.username.includes(q) || `${r.first_name} ${r.last_name}`.toLowerCase().includes(q))
    if (p_sort === 'active') rows = rows.sort((a, b) => b.sessions_30d - a.sessions_30d)
    if (p_sort === 'newest') rows = rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    return { total: rows.length, active_30d: rows.filter(r => r.last_seen).length, rows: rows.slice(0, p_limit ?? 50) }
  }

  const activity = ({ p_user }) => {
    const p = PEOPLE.find(x => x.id === p_user)
    if (!p) return null
    const minutes = [12, 0, 8, 0, 25, 45, 50, 0, 6, 0, 9, 22, 40, 28, 7, 10, 0, 0, 6, 41, 38, 0, 8, 9, 0, 24, 44, 20, 9, 0, 7, 21, 6, 47, 24]
    return {
      id: p.id, ...person(p), created_at: iso(nowMs - 58 * DAY), first_seen_as_guest: iso(nowMs - 60 * DAY),
      platforms: ['ios', 'web'], last_seen: iso(nowMs - 10_000), online: true, screen: '/event/[id]',
      platform: 'ios', app_version: '1.6.0', sessions_30d: 48, median_session_s: 540,
      days: minutes.map((m, i) => ({ day: dayKey(nowMs - (34 - i) * DAY), minutes: m })),
      rsvps: 11, hosted: 2, kudos_given: 14,
      recent: [
        { id: 's-now', started_at: iso(nowMs - 24 * MIN), last_seen: iso(nowMs - 10_000), platform: 'ios', app_version: '1.6.0', screens: ['/', '/event/[id]', '/chat', '/chat/[id]', '/event/[id]'] },
        { id: 's-2', started_at: iso(nowMs - 5 * 60 * MIN), last_seen: iso(nowMs - 5 * 60 * MIN + 6 * MIN), platform: 'ios', app_version: '1.6.0', screens: ['/', '/event/[id]'] },
        { id: 's-3', started_at: iso(nowMs - DAY - 3 * 60 * MIN), last_seen: iso(nowMs - DAY - 3 * 60 * MIN + 18 * MIN), platform: 'web', app_version: null, screens: ['/tournaments', '/leagues'] },
        { id: 's-4', started_at: iso(nowMs - 3 * DAY), last_seen: iso(nowMs - 3 * DAY + 41 * MIN), platform: 'ios', app_version: '1.6.0', screens: ['/scorekeeper', '/scorekeeper/[id]', '/scorekeeper/[id]/sheet'] },
      ],
    }
  }

  const events = ({ p_from, p_to }) => ({
    from: p_from, to: p_to,
    outside_links: {
      taps: 41, people: 19,
      by_kind: { session: 27, league: 9, tournament: 3, court: 2 },
      top_orgs: [
        { org: 'Volleyworld', taps: 14, people: 8 },
        { org: 'ACES', taps: 9, people: 6 },
        { org: 'ATX Beach', taps: 8, people: 5 },
        { org: 'Austin Sports & Social Club', taps: 6, people: 4 },
      ],
    },
    shares: { taps: 23, people: 11, by_method: { share_sheet: 15, copy_link: 6, web_share: 2 } },
    filters: [
      { filter: 'tournament', surface: 'all', times: 31, people: 14 },
      { filter: 'open_play', surface: 'sand', times: 18, people: 9 },
      { filter: 'all', surface: 'indoor', times: 7, people: 5 },
    ],
    scorekeeper: { started: 9, finished: 6, people: 3 },
    guest_funnel: { guests: 134, signed_in: 12, rsvped: 7 },
  })

  // Search terms (#574): only terms seen on 3+ devices come back from the server.
  const searchTerms = () => ({
    min_devices: 3,
    searches: 212,
    terms: [
      { term: 'sand', searches: 42, devices: 18, empty: 0 },
      { term: 'beginner', searches: 31, devices: 12, empty: 3 },
      { term: 'zilker', searches: 12, devices: 4, empty: 9 },
      { term: 'womens', searches: 9, devices: 5, empty: 2 },
    ],
    no_results: [
      { term: 'zilker', searches: 12, devices: 4, empty: 9 },
      { term: 'beginner', searches: 31, devices: 12, empty: 3 },
      { term: 'womens', searches: 9, devices: 5, empty: 2 },
    ],
  })

  return {
    current_user_is_admin: () => true,
    admin_search_terms: searchTerms,
    admin_metrics_events: events,
    admin_metrics_overview: overview,
    admin_online_now: online,
    admin_traffic_series: traffic,
    admin_retention: retention,
    admin_refund_metrics: refunds,
    admin_users: users,
    admin_user_activity: activity,
  }
}
