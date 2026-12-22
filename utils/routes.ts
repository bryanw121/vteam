import type { Href } from 'expo-router'
import type { Surface } from '../types'
import { withView } from './urlState'
import { VIEW, type ViewOf } from './urlViews'

/**
 * Typed route builders — the one place route strings are written and the one
 * place they are cast to `Href`. Screens call `router.push(routes.event(id))`
 * and never build `/event/${id}` or cast to `any` themselves.
 *
 * Expo Router's typed routes are off, so `Href` is currently `string | object`.
 * If typed routes are switched on later, only the `href` helper below changes.
 *
 * Every builder returns a plain string at runtime. The type is `Href & string`
 * so a result can be passed to `router.push/replace` and also compared or
 * prefix-matched as a string (see utils/authGate.ts).
 */
export type RouteString = Href & string

const href = (path: string) => path as RouteString

/**
 * Whether `path` is safe to hand to the router: an in-app absolute path. Rejects
 * protocol-relative (`//host`), absolute URLs (`https://`, `javascript:`) and any
 * backslash (browsers read `/\host` as `//host`).
 * Use before pushing a path that came from outside the app (notification
 * deep links, `?from=` params).
 */
export function isAppPath(path: unknown): path is string {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && !path.includes('://') && !path.includes('\\')
}

/** Wrap a runtime path (post-sign-in redirect, `?from=`, tab path) for the router. Validate untrusted input with `isAppPath` first. */
export const toRoute = href

export type SettingsSection =
  | 'account'
  | 'payments'
  | 'hosted'
  | 'history'
  | 'cheers'
  | 'silenced'
  | 'friends'
  | 'hidden'
  | 'notifications'
  | 'display'
  | 'feedback'
  | 'badges'
  | 'delete-account'
  | 'ad-free'
  | 'experimental'
  | 'metrics'

export type HostRouteOptions = {
  /** Event id to edit. */
  edit?: string
  /** Post again: a new game filled in from this one, a week (or more) later. */
  again?: string
  /** Prefill the player limit. */
  maxAttendees?: number
  /** Open the host screen on the template picker. */
  mode?: 'templates'
  /** Prefill the location (e.g. a venue name from Book a court). */
  location?: string
  /** Prefill the surface. */
  surface?: Surface
  /** Prefill the club (one the host owns). */
  clubId?: string
  /** Prefill the start (ISO instant), e.g. a club poll's winning time. */
  date?: string
  /** Prefill the title. */
  title?: string
  /** The poll option this game answers (#673): its voters are told when it's posted. */
  pollOptionId?: string
  /** The club poll this event answers (#175): linked to it once saved. */
  pollId?: string
}

export const routes = {
  // ── Tabs ────────────────────────────────────────────────────────────────
  /** Events tab; `view` puts filters and a day in the link (`/?type=tournament&day=2026-11-14`). */
  events: (view: ViewOf<'feed'> = {}) => href(withView('/', VIEW.feed, view)),
  clubs: (view: ViewOf<'clubs'> = {}) => href(withView('/clubs', VIEW.clubs, view)),
  /** Search games, hosts and clubs (#176); public. */
  search: (view: ViewOf<'search'> = {}) => href(withView('/search', VIEW.search, view)),
  /** A place to play (#724): everything on there. Public. `from` says what opened it. */
  place: (region: string, slug: string, from?: 'session' | 'search') =>
    href(`/place/${encodeURIComponent(region)}/${encodeURIComponent(slug)}${from ? `?from=${from}` : ''}`),
  chat: () => href('/chat'),
  /** Your own Profile tab; `{ edit: true }` opens the profile editor. */
  profile: (view: ViewOf<'profile'> = {}) => href(withView('/profile', VIEW.profile, view)),

  // ── Detail screens ──────────────────────────────────────────────────────
  /** Event page; `{ tab: 1 }` opens People (`?tab=people`). */
  event: (id: string, view: ViewOf<'event'> = {}) => href(withView(`/event/${id}`, VIEW.event, view)),
  /** Event page that returns to `from` (a path, possibly with a query) on back. */
  eventFrom: (id: string, from: string) => href(`/event/${id}?from=${encodeURIComponent(from)}`),
  club: (id: string) => href(`/club/${id}`),
  clubCreate: () => href('/club/create'),
  /** Another user's profile (your own is the Profile tab: `routes.profile()`). */
  profileOf: (id: string) => href(`/profile/${id}`),
  conversation: (id: string) => href(`/chat/${id}`),
  tournament: (id: string, view: ViewOf<'tournament'> = {}) => href(withView(`/tournament/${id}`, VIEW.tournament, view)),
  tournamentCreate: () => href('/tournament/create'),
  /** The host edits a tournament (#402). Account-only. */
  tournamentEdit: (id: string) => href(`/tournament/edit/${id}`),
  /** Organizer of a solo sign-up tournament (#282): pin, shuffle and post teams. */
  tournamentMakeTeams: (id: string) => href(`/tournament/make-teams/${id}`),
  tournaments: (view: ViewOf<'tournaments'> = {}) => href(withView('/tournaments', VIEW.tournaments, view)),
  /** Leagues around town open for sign-up (Schelagg's programs feed). Public. */
  leagues: (view: ViewOf<'leagues'> = {}) => href(withView('/leagues', VIEW.leagues, view)),
  /** Live scores and brackets of an outside tournament that runs on the Google Sheet app (`programId`: Schelagg id). Public. */
  /** Find a team for an outside tournament or league (#304). Public: guests see the count. */
  findATeam: (programId: string, view: ViewOf<'findATeam'> = {}) =>
    href(withView(`/find-a-team/${encodeURIComponent(programId)}`, VIEW.findATeam, view)),
  programScores: (programId: string, view: ViewOf<'scores'> = {}) =>
    href(withView(`/scores/${encodeURIComponent(programId)}`, VIEW.scores, view)),
  /** Scorekeeping for that tournament: PIN, pick a game, score it into the Sheet. Public (the Sheet checks the PIN). */
  programScorekeeper: (programId: string) => href(`/scores/${encodeURIComponent(programId)}/keep`),

  host: (opts: HostRouteOptions = {}) => {
    const query: string[] = []
    if (opts.edit !== undefined) query.push(`edit=${encodeURIComponent(opts.edit)}`)
    if (opts.again !== undefined) query.push(`again=${encodeURIComponent(opts.again)}`)
    if (opts.maxAttendees !== undefined) query.push(`maxAttendees=${opts.maxAttendees}`)
    if (opts.mode !== undefined) query.push(`mode=${opts.mode}`)
    if (opts.location) query.push(`location=${encodeURIComponent(opts.location)}`)
    if (opts.surface !== undefined) query.push(`surface=${opts.surface}`)
    if (opts.clubId) query.push(`clubId=${encodeURIComponent(opts.clubId)}`)
    if (opts.date) query.push(`date=${encodeURIComponent(opts.date)}`)
    if (opts.title) query.push(`title=${encodeURIComponent(opts.title)}`)
    if (opts.pollId) query.push(`pollId=${encodeURIComponent(opts.pollId)}`)
    if (opts.pollOptionId) query.push(`pollOptionId=${encodeURIComponent(opts.pollOptionId)}`)
    return href(query.length ? `/host?${query.join('&')}` : '/host')
  },

  /** Court availability at venues that rent by the hour; booking itself happens on the venue's site. Public. */
  book: (view: ViewOf<'book'> = {}) => href(withView('/book', VIEW.book, view)),

  /** Terms and Conditions / Privacy Policy. Public (outside the auth gate). */
  terms: () => href('/terms'),
  /** The component lab: shared UI drawn alone for the browser checks (mocked export only). */
  uiLab: () => href('/ui-lab'),
  privacy: () => href('/privacy'),
  /** Public page on how to delete an account (the URL Google Play asks for). */
  deleteAccountInfo: () => href('/delete-account'),

  notifications: () => href('/notifications'),

  /** Player setup after sign-up (#156); `next` is where to go after Done or Skip (an in-app path). */
  welcome: (next?: string) => href(next ? `/welcome?next=${encodeURIComponent(next)}` : '/welcome'),

  /** Experimental scorekeeper (Settings → Experimental features): Simple | Official (`?mode=`). Matches live on the device. */
  scorekeeper: (view: ViewOf<'scorekeeper'> = {}) => href(withView('/scorekeeper', VIEW.scorekeeper, view)),
  scorekeeperNew: () => href('/scorekeeper/new'),
  scorekeeperMatch: (id: string) => href(`/scorekeeper/${encodeURIComponent(id)}`),
  scorekeeperSheet: (id: string) => href(`/scorekeeper/${encodeURIComponent(id)}/sheet`),
  scorekeeperCopy: (id: string) => href(`/scorekeeper/${encodeURIComponent(id)}/copy`),
  settings: (section?: SettingsSection) => href(section ? `/settings/${section}` : '/settings'),
  /** Admin usage metrics (Profile → Admin metrics); `tab` opens a section other than Overview. Admins only (the server checks). */
  metrics: (tabOrView?: 'live' | 'people' | 'retention' | ViewOf<'metrics'>) =>
    href(withView('/settings/metrics', VIEW.metrics, typeof tabOrView === 'string' ? { tab: tabOrView } : tabOrView ?? {})),
  /** Settings → Badges with one badge's details open. */
  badge: (type: string) => href(withView('/settings/badges', VIEW.badges, { badge: type })),
  /** Settings → Submit feedback, set to a bug report or a feature request. */
  feedback: (type: 'feature' | 'bug') => href(withView('/settings/feedback', VIEW.feedback, { type })),
  /** One person's usage (Admin metrics → People). */
  metricsPerson: (id: string) => href(`/settings/metrics/${encodeURIComponent(id)}`),

  // ── Groups ──────────────────────────────────────────────────────────────
  /** Sign in; `{ mode: 'reset' }` opens Forgot password, `'code'` the emailed-code form. */
  login: (view: ViewOf<'login'> = {}) => href(withView('/(auth)/login', VIEW.login, view)),
  register: () => href('/(auth)/register'),
  /** Set a new password (where reset emails link, #223). */
  resetPassword: () => href('/(auth)/reset-password'),
  /** The signed-in app group (resolves to the Events tab). */
  app: () => href('/(app)'),
}
