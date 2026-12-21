/**
 * What scripts/shots/stability-flow.mjs checks (#255). Data only: screens to
 * scroll and come back to, the shareable links to round-trip, and the tour
 * walks. `__tests__/stabilityCases.test.ts` fails when a key of `VIEW`
 * (utils/urlViews.ts) has no link case here, so a new link param gets one.
 */
import { IDS } from './fixtures/index.mjs'
import { SCREENS } from './screens.mjs'

/**
 * Screens checked for a jump or a layout shift on refresh, and for coming back
 * to the same offset on Back. `child` is how to leave for a child screen from
 * partway down the page: it is scrolled into the middle of the viewport (that
 * offset is what Back must restore), then clicked.
 * `backOn`: the only surfaces where Back is checked, when it isn't both.
 * `guest`: also checked signed out. `pr`: also in PR mode (the rest run nightly).
 * `fresh`: reload without the device's saved reads (lib/querySnapshot), like a first visit.
 */
export const SCROLL_SCREENS = [
  { screen: 'events', path: '/', child: { testIdPrefix: 'event-card', nth: 5 }, guest: true, pr: true },
  { screen: 'profile', path: '/profile', child: { testIdPrefix: 'profile-menu-', last: true }, pr: true },
  { screen: 'clubs', path: '/clubs', child: null, guest: true },
  // Back on phones only: on desktop the list stays beside the chat and switching adds no history (chat-panes-flow.mjs).
  { screen: 'chat', path: '/chat', child: { testIdPrefix: 'conversation-row', last: true }, backOn: ['phone'] },
  { screen: 'tournaments', path: '/tournaments', child: { testIdPrefix: 'tournament-row-', last: true }, guest: true, pr: true },
  // First visit: the club tournaments load while a placeholder holds their space (#288).
  { screen: 'tournaments-first', path: '/tournaments', child: null, fresh: true, pr: true },
  // A game the fixture viewer doesn't host, so the host and roster cells open profiles signed in too (#376).
  { screen: 'event', path: `/event/${IDS.event.fridayNight}`, child: { text: 'Host' }, guest: true, pr: true },
  { screen: 'event-people', path: `/event/${IDS.event.fridayNight}?tab=people`, child: { testIdPrefix: 'roster-player-', last: true }, guest: true, pr: true },
  { screen: 'club', path: `/club/${IDS.club.eastside}`, child: { testIdPrefix: 'event-card', last: true }, guest: true, pr: true },
]

/**
 * One case per `VIEW` entry (the `view` field names it). `keep`: the params the
 * address must still have once the screen has settled. `change`: one control to
 * use and the params it must leave (`null` = absent). `tabSwitch`: on phones,
 * switch to that tab and back; the view must survive. `expectText`: shown on open.
 * `day(n)` in a link is today + n days in the fixtures' time zone.
 */
export const LINK_CASES = [
  { view: 'feed', path: '/?type=tournament&surface=sand&day={day2}..{day4}', keep: { type: 'tournament', surface: 'sand', day: '{day2}..{day4}' }, tabSwitch: 'clubs' },
  { view: 'feed', path: `/?club=c:${IDS.club.eastside}`, keep: { club: `c:${IDS.club.eastside}` } },
  // Distance (#709): the link keeps `within` even before the device's location is known.
  { view: 'feed', path: '/?within=10&surface=sand', keep: { within: '10', surface: 'sand' } },
  { view: 'event', path: `/event/${IDS.event.sundaySand}?tab=people`, keep: { tab: 'people' }, change: { testId: 'event-tab-discussion' }, after: { tab: 'discussion' } },
  { view: 'tournament', path: `/tournament/${IDS.tournament.upcoming}?tab=schedule`, keep: { tab: 'schedule' }, change: { role: 'tab', text: 'Teams' }, after: { tab: 'teams' } },
  { view: 'tournaments', path: '/tournaments?view=past', keep: { view: 'past' }, change: { testId: 'tournaments-upcoming' }, after: { view: null } },
  { view: 'tournaments', path: '/tournaments?host=NAGVA', keep: { host: 'NAGVA' }, change: { text: 'All hosts', exact: false }, after: { host: null } },
  { view: 'leagues', path: '/leagues?host=ACES', keep: { host: 'ACES' }, change: { text: 'All hosts', exact: false }, after: { host: null } },
  { view: 'findATeam', path: '/find-a-team/shots-program-4?pos=setter', keep: { pos: 'setter' }, change: { testId: 'free-agent-want-filter-team' }, after: { want: 'team' } },
  { view: 'search', path: '/search?q=sand', keep: { q: 'sand' }, change: { testId: 'search-scope-mine_past' }, after: { scope: 'mine_past' } },
  // Clubs has no filter chips since the Party invite layout; an old `filter` in a link is left alone.
  { view: 'clubs', path: '/clubs?q=sand', keep: { q: 'sand' }, tabSwitch: 'events' },
  // The mock has no court calendars, so Book draws no surface chips: the link is only checked to stay.
  { view: 'book', path: '/book?day={day2}&surface=sand', keep: { day: '{day2}', surface: 'sand' } },
  { view: 'profile', path: '/profile?edit=1', keep: { edit: '1' }, expectText: 'First Name', tabSwitch: 'events' },
  { view: 'badges', path: '/settings/badges?badge=event_host', keep: { badge: 'event_host' } },
  { view: 'history', path: '/settings/history?filter=hosted', keep: { filter: 'hosted' }, change: { testId: 'history-filter-attended' }, after: { filter: null } },
  { view: 'feedback', path: '/settings/feedback?type=bug', keep: { type: 'bug' }, change: { text: 'Feature', exact: false }, after: { type: null } },
  { view: 'metrics', path: '/settings/metrics?tab=people&range=7&sort=active', keep: { tab: 'people', range: '7', sort: 'active' }, change: { text: 'Live' }, after: { tab: 'live' } },
  // No Sheet URL in the mock, so the scores screen draws its empty state: the link is only checked to stay.
  { view: 'scores', path: '/scores/texasao-2026-11-14?view=brackets&division=Gold', keep: { view: 'brackets', division: 'Gold' } },
  { view: 'login', path: '/login?mode=reset', guest: true, keep: { mode: 'reset' } },
  { view: 'scorekeeper', path: '/scorekeeper?mode=official', keep: { mode: 'official' }, change: { testId: 'scorekeeper-mode-simple' }, after: { mode: null } },
]

const TYPES = ['all', 'open_play', 'tournament']
const SURFACES = ['any', 'indoor', 'sand', 'grass']

/**
 * Intro tour walks. Each: viewport, how it starts ('profile': "Take the tour",
 * signed in; 'banner': the Austin banner's action, as a guest), and the feed
 * filter state, set from a link or saved on the device (localStorage
 * `vteam.feedFilters`). PR mode: every state from a link on phones, a spread on
 * desktop and saved; `full` adds every combination.
 */
export function tourCases(full) {
  const all = []
  for (const viewport of ['phone', 'desktop']) for (const type of TYPES) for (const surface of SURFACES) for (const mode of ['link', 'saved'])
    all.push({ viewport, start: 'profile', type, surface, mode })
  for (const viewport of ['phone', 'desktop']) for (const [type, surface] of [['all', 'any'], ['tournament', 'any'], ['open_play', 'sand'], ['tournament', 'grass']]) for (const mode of ['link', 'saved'])
    all.push({ viewport, start: 'banner', type, surface, mode })
  if (full) return all
  const spread = new Set(['all/any', 'tournament/any', 'open_play/sand', 'tournament/grass'])
  return all.filter(c =>
    c.start === 'banner' ? c.mode === 'link' && (c.type === 'all' || c.type === 'tournament' && c.surface === 'grass')
      : c.mode === 'link' ? c.viewport === 'phone' || spread.has(`${c.type}/${c.surface}`)
        : c.viewport === 'phone' && spread.has(`${c.type}/${c.surface}`))
}

/**
 * Raw route names (#306): every route in `SCREENS` is opened and its visible text sampled
 * while it loads; "event/[id]" or "(tabs)" on screen means a stack header showed the route's
 * file name. PR mode opens the stack screens that load lazily or draw their own header
 * (`RAW_ROUTE_PR`); the nightly run opens every route, signed in and as a guest where the
 * screen entry is a guest one.
 */
export const RAW_ROUTE_PR = ['/event/', '/tournament/', '/club/', '/profile/', '/chat/', '/search', '/tournaments', '/leagues']

export function rawRouteCases(full) {
  const seen = new Set()
  const cases = []
  for (const [name, s] of Object.entries(SCREENS)) {
    const path = s.route
    const signedIn = s.signedIn !== false
    const key = `${path.split('#')[0]}|${signedIn}`
    if (seen.has(key) || path.includes('#')) continue
    seen.add(key)
    if (!full && !RAW_ROUTE_PR.some(p => path.startsWith(p))) continue
    cases.push({ name, path, signedIn })
  }
  return cases
}

/**
 * Forward trips for the `nav` check (Dec 3 2026): tap from a screen to another and the page must
 * never go blank in between (opening a screen whose code wasn't loaded showed nothing for
 * ~300 ms). `tap`: `testId`, or `testIdPrefix` with `nth` (default 0); per surface when the
 * control differs (`phone` / `desktop`). `pr`: also in the PR run.
 */
export const NAV_CASES = [
  { name: 'events-event', from: '/', tap: { testIdPrefix: 'event-card', nth: 1 }, guest: true, pr: true },
  { name: 'events-search', from: '/', tap: { phone: { testId: 'events-search-button' }, desktop: { testId: 'top-bar-search' } }, pr: true },
  { name: 'profile-history', from: '/profile', tap: { testId: 'profile-menu-history' }, pr: true },
  { name: 'profile-friends', from: '/profile', tap: { testId: 'profile-menu-friends' } },
  { name: 'profile-notifications', from: '/profile', tap: { testId: 'profile-menu-notifications' } },
  { name: 'clubs-club', from: '/clubs', tap: { testIdPrefix: 'club-tile-' }, pr: true },
  { name: 'chat-conversation', from: '/chat', tap: { phone: { testIdPrefix: 'conversation-row' }, desktop: { testIdPrefix: 'conversation-row', nth: 1 } } },
  { name: 'tournaments-tournament', from: '/tournaments', tap: { testIdPrefix: 'tournament-row-' } },
]

export function navCases(full) {
  const cases = []
  for (const c of NAV_CASES) {
    if (!full && !c.pr) continue
    for (const viewport of ['phone', 'desktop']) for (const signedIn of c.guest ? [true, false] : [true]) {
      if (!full && !signedIn) continue
      cases.push({ ...c, viewport, signedIn })
    }
  }
  return cases
}
