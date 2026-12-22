import type { FeedFilter, SurfaceFilter, FeedbackKind, UrlCodec } from '../types'
import type { FeedDistance } from '../types/feedRegion'
import { DISTANCE_CHOICES } from '../constants/feedRegions'
import type { MetricsRangeDays, AdminUserSort, MetricsTab, TrafficSpan } from '../types/metrics'
import { hostsCodec } from './feedHosts'
import { flag, oneOf, optionalOneOf, rowId, tabIndexCodec, text } from './urlState'

/**
 * Each screen's URL params and how they parse (see utils/urlState). The one
 * place the param names are written: screens read and write them with
 * `useUrlParam(name, VIEW.x.y)`, and `routes.*` builds links from the same codecs.
 * Pure; no React Native imports (routes.ts is imported everywhere).
 */

const SURFACES = ['any', 'indoor', 'sand', 'grass'] as const satisfies readonly SurfaceFilter[]

/** Event page tabs, in EVENT_TABS order (components/event/EventTabBar; a test keeps them in step). */
export const EVENT_TAB_LABELS = ['Details', 'People', 'Discussion', 'Cheers'] as const
/** Tournament page tabs, in TOURNAMENT_TABS order (constants/tournamentCopy; a test keeps them in step). */
export const TOURNAMENT_TAB_LABELS = ['Overview', 'Teams', 'Schedule', 'Results', 'Discussion'] as const

export const VIEW = {
  /**
   * Events feed: `/?type=tournament&surface=sand&day=2026-11-14`, or a range of days
   * `day=2026-11-14..2026-11-17` (Dec 7 2026, like Google Flights). Checked against today by `feedDayRange`.
   */
  feed: {
    type: oneOf<FeedFilter>(['all', 'open_play', 'tournament'], 'all'),
    surface: oneOf<SurfaceFilter>(SURFACES, 'any'),
    /** How far (#709), in the city's unit: `within=10`. Applies only once the device's location is known. */
    within: oneOf<FeedDistance>(['any', ...DISTANCE_CHOICES], 'any'),
    /** Clubs and hosts (#557): `club=c:<club id>,h:<host id>,v:<venue>`. */
    club: hostsCodec,
    day: text(21),
    /** An outside session's sheet over the feed (#348): `/?session=<external_sessions.id>`. */
    session: rowId,
    /** An outside tournament's sheet over the feed (#395): `/?program=<external_programs.id>`. */
    program: rowId,
  },
  /** `r=1`: opened from a shared game recap (#227), counted once as `recap_link_opened`. `posted=1`: just published by its host, who gets the share sheet. */
  event: { tab: tabIndexCodec(EVENT_TAB_LABELS), r: flag, posted: flag },
  tournament: { tab: tabIndexCodec(TOURNAMENT_TAB_LABELS) },
  tournaments: {
    view: oneOf(['upcoming', 'past'] as const, 'upcoming'),
    /** An organizer's name as listed; one no longer listed shows everyone. */
    host: text(60),
    /** An outside tournament's sheet (#395): `/tournaments?program=<external_programs.id>`, what a shared link opens. */
    program: rowId,
  },
  /** `/leagues?host=ACES&program=<id>`: a league's sheet (#395). */
  leagues: { host: text(60), program: rowId },
  /** Scorekeeper home: `/scorekeeper?mode=official`. Simple (the default) is the plain point counter, Official the USAV / NAGVA scoresheet. */
  scorekeeper: { mode: oneOf(['simple', 'official'] as const, 'simple') },
  /** Live scores from a tournament's Google Sheet: `/scores/<program id>?view=brackets&division=Gold`. */
  scores: {
    view: oneOf(['live', 'pools', 'brackets', 'teams'] as const, 'live'),
    division: text(40),
    /** A team's page on the Teams tab (`?view=teams&team=Bag%20toss`). */
    team: text(80),
  },
  /** Find a team (#304): `/find-a-team/<program id>?pos=setter&want=partner`. */
  findATeam: {
    pos: oneOf(['any', 'setter', 'outside_hitter', 'opposite_hitter', 'middle_blocker', 'libero', 'defensive_specialist'] as const, 'any'),
    want: oneOf(['any', 'partner', 'team', 'players'] as const, 'any'),
  },
  clubs: {
    filter: oneOf(['joined', 'nearby', 'popular'] as const, 'joined'),
    q: text(60),
  },
  /** Search (#176): `/search?q=zilker&scope=mine_past`; `program` is the open league's sheet. */
  search: { q: text(60), scope: oneOf(['upcoming', 'mine_past'] as const, 'upcoming'), program: rowId },
  book: { day: text(10), surface: oneOf<SurfaceFilter>(SURFACES, 'any') },
  profile: { edit: flag },
  badges: { badge: text(40) },
  feedback: { type: oneOf<FeedbackKind>(['feature', 'bug'], 'feature') },
  /** Games I played (#659): `/settings/history?filter=hosted`. */
  history: { filter: oneOf(['attended', 'hosted'] as const, 'attended') },
  metrics: {
    tab: oneOf<MetricsTab>(['overview', 'live', 'people', 'retention', 'search', 'refunds', 'reports'], 'overview'),
    range: {
      parse: raw => (raw === '7' ? 7 : raw === '90' ? 90 : 30),
      format: v => (v === 30 ? undefined : String(v)),
    } satisfies UrlCodec<MetricsRangeDays>,
    span: oneOf<TrafficSpan>(['1h', '3h', '12h', '1d', '3d', '1w', '30d'], '1h'),
    q: text(60),
    sort: oneOf<AdminUserSort>(['last_seen', 'active', 'newest'], 'last_seen'),
  },
  login: { mode: optionalOneOf(['reset', 'code'] as const) },
} as const

/** The values a screen's link can carry, from its codecs. */
export type ViewOf<K extends keyof typeof VIEW> = {
  [P in keyof (typeof VIEW)[K]]?: (typeof VIEW)[K][P] extends UrlCodec<infer T> ? T : never
}
