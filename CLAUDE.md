# vteam — Steering Document

## What This App Is
A volleyball club app. Members find and join open play sessions and tournaments, track their stats and reputation, and get notified about club activity. Built with React Native + Expo for iOS, Android, and web.

---

## Tenet: scalable by design (cities first)
vteam will run in more cities than Austin. Design every feature so adding a city is configuration and data, not code: a new city should need an entry in `constants/feedRegions.ts` (and Skelly feeds that carry it), never a change to screens, hooks, queries or the schema, and never an architecture change.
- No city in code: city names, ids, time zones, coordinates and "around Austin" copy come from the viewer's city (`useFeedCity()` / `useFeedRegion()`, `constants/feedRegions.ts`), not literals. `__tests__/noHardcodedCity.test.ts` fails on a new one; its list of files still assuming Austin only shrinks.
- Per-city data is keyed by region (`region` columns, `?region=` reads), never one table or constant per city.
- Times show in the event's or city's zone, never the device's or a fixed Austin zone: game times, days and "today" go through `utils/cityTime` (`cityTime`, `cityDate`, `cityParts`, `cityDateKey`, `cityToday`; #527), in the zone of the viewer's feed city (`FEED_REGIONS[].timeZone`, set by `useFeedCity`). The game page adds "5:30 PM your time" only when the phone's clock differs. `__tests__/cityTimeZone.test.ts` fails on any device-zone time (its list is empty since #527 part 3) unless that line carries a reviewed `// wall clock: …` or `// device clock: …` note, and CI's `scripts/shots/timezone-flow.mjs` opens Events and a game in Los Angeles and London and compares them with Chicago.
- When a feature only exists in one city for now (Book a court), it says so from the city's data and hides elsewhere; it doesn't assume everyone is in Austin.
- What a city has lives on its `FEED_REGIONS` entry (#658): `venues` (the host's location sheet lists only the viewer's city's, each with coordinates so a picked venue lands in that city's feed; `regionVenues`, `venueByName`, which also places older games saved by name without coordinates) and `courts` (Book a court: the Host sheet offers it only there, `createMenuFor`; the screen's header and times come from that city). Copy that names the covered cities uses `coveredCityNames()`. `__tests__/cityVenues.test.ts` checks every venue has coordinates inside its own city.
- A design that would need rework for a second city is called out in its PR, with the extension path.

## On-demand notes: read the one your work touches (Dec 9 2026)
This file holds only the rules every change needs. The details of each area live in `docs/agents/`, and are read when the work touches that area, so a session doesn't pay for all of them on every step. **Before changing an area, read its file.** New details go in the matching file, never here: `__tests__/claudeMdBudget.test.ts` fails when this file passes 25 KB or a `docs/agents` file isn't listed below.

| Read this | When the work touches |
| --- | --- |
| `docs/agents/layout.md` | where things live, the tables, which RPCs exist |
| `docs/agents/navigation.md` | tabs, Back, gestures, `.web.tsx` files, links and `?params` (`VIEW`, `useUrlParam`), the desktop frame |
| `docs/agents/web-performance.md` | first load, snapshots, startup reads, scroll memory, lazy chunks, bundle size, Sentry, deploys while a tab is open |
| `docs/agents/feed.md` | the Events feed, outside sessions and programs from Skelly, Find a team, live scores, search, the city, day window, filters, hiding |
| `docs/agents/games.md` | the game page, host form, court queue, pay to join (Squarespace), who is in a game, points, recap, weather, link previews |
| `docs/agents/tournaments.md` | anything tournament |
| `docs/agents/social.md` | chat, clubs, friends, polls, reports, profile |
| `docs/agents/notifications.md` | inbox rows, push (phone and web), reminders, new game alerts |
| `docs/agents/accounts.md` | guests, sign-in and sign-up, account deletion, rate limits, private data, Terms and Privacy |
| `docs/agents/ui.md` | UI primitives, common code patterns, toasts, banners, tours, light and dark, splash, text size, badges, ads, the scorekeeper |
| `docs/agents/ops.md` | metrics, job health, exports, outages, crashes, phone builds and TestFlight, CI and beta, test layers, migration details |
| `docs/agents/roadmap.md` | planning a feature from the original roadmap |

## Always: CI, beta and schema changes
- CI never touches live. CI and e2e use the **vteam beta** project (`uifolvbwtrbcmfrvelnl`), a free Nano server: keep one PR's suite on it at a time, and don't rerun CI in a loop against a struggling beta. Live is `rmelsdqgrpfjzqisycdl`.
- Every migration is a pair, `supabase/migrations/<ts>_<name>.sql` + `.down.sql`, ending with `select public.note_migration('<file>');` / `unnote_migration`. Expand, then contract: only additive changes ride with code; a drop, rename or type change is a later PR with `-- contract: <why>`. A changed SQL function ships a pgTAP scenario in `supabase/tests/` (or `-- no-test: <why>`). Beta first (Beta migrations workflow), live on merge (Apply migrations), then regenerate `types/database.ts` from live; never hand-edit it, and never edit either schema in the dashboard. Details: `docs/agents/ops.md`.
- A new cron job needs an entry in `EXPECTATIONS` (`scripts/job-health.mjs`) and a slower beta schedule. A new table the app writes needs its row in `supabase/tests/client_writes.test.sql`; a policy change, its row in `e2e/rls/matrix.ts`.
- Shrink-only baselines (axe, UI consistency, text fit, startup, stability, `noHardcodedCity`, `textCanGrow`, …): lower them when counts drop, never raise one to get a PR through.
- A change players will notice adds a line to `docs/whats-new.md` in players' words.

## Tech Stack
- **React Native 0.88 / Expo SDK 58** with Expo Router (file-based routing). A custom `app/+html.tsx` must render `headNodes` / `bodyNodes` from `useServerDocumentContext()` (the app scripts arrive there)
- **React Native Web** for browser support
- **Supabase** for auth (email/password) and PostgreSQL database
- **TypeScript** (strict mode)

## Key Architectural Decisions
The rest of the decisions are in `docs/agents/` (above).

### No third-party state management
Only React hooks (`useState`, `useRef`, `useContext`). Server state lives in `lib/query` (module-level cache behind `useQuery`/`useMutation`); global UI state lives in context (`SessionProvider` for auth, `TabsShellContext`/`TabsActiveContext` for the pager).

## Code Conventions

- **Functional components only**, explicitly typed `type Props = { ... }`
- **Types live in `types/`**, never inline in components. `types/database.ts` is generated; app-level types are derived from it in `types/index.ts` (or a sibling file there)
- **Shared styles in `constants/styles.ts`** via a single `StyleSheet.create` — reference as `shared.xyz`. Add new shared styles there rather than inline
- **Design tokens in `constants/theme.ts`** (`theme.colors`, `theme.spacing`, `theme.font`, `theme.radius`) — never hardcode colors or font sizes
- **File names**: components PascalCase, hooks/utils camelCase, routes lowercase
- **One hook per concern**, built on `lib/query`: `useSession` for the signed-in user, `useMyProfile`, `useMonthEvents` for the event feed, `hooks/event/*` for event detail. A new read gets a hook (or a `useQuery` in the screen if it is used once); new code never calls `supabase.from()` for reads inside effects (older settings/history, settings/hosted and profile/[id] still do; migrate them when you touch them)
- **Button words** (Dec 3 2026): every button, chip and sheet title is sentence case ("Join waitlist", "Publish schedule"; names keep their capitals: Squarespace, NAGVA), and a player's game is a "game" ("Join game", "Leave game"; the event footer's words are `EVENT_FOOTER_COPY` in `constants/copy.ts`). `__tests__/buttonLabelCase.test.ts` fails on a Title Case label; add a real name to its `PROPER_NOUNS`
- **Values come from constants**: colors/gradients from `theme` (including `theme.colors.white` / `black`, `medal*`, `theme.gradients.brand`), breakpoints from `BREAKPOINTS`, route strings from `routes.*`, user-facing strings shared by 2+ places from `constants/copy.ts` (`GENERIC_ERROR_MESSAGE`, `NETWORK_ERROR_MESSAGE`, `SKILL_LEVEL_LABELS`)
- **Dates**: always use `cleanDate(date: Date)` from `utils/` to convert to ISO string before inserting into Supabase
- **Date labels** go through `utils/dateFormat` (`formatDate` / `formatTime` / `formatDateTime`, same output as the `Date.prototype.toLocale*String` they replace; `formatWith` / `formatDateParts` for `Intl.DateTimeFormat`): it keeps one formatter per locale and options, where `toLocaleDateString('en-US', {…})` builds a new one each call (~0.4 ms on a slow phone; the Events first paint spent 43–124 ms on them, #342). `__tests__/noAdHocDateFormat.test.ts` fails on a new per-call formatter
- **Keep it simple**: don't abstract until there are at least 3 real use cases. Prefer a few extra lines of clear code over a premature helper

## Environment Variables
Stored in `.env` (not committed):
```
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_ANON_KEY=...
EXPO_PUBLIC_WEB_ORIGIN=https://vteamvolleyball.com   # optional; where shared links point
EXPO_PUBLIC_VAPID_PUBLIC_KEY=...                       # optional; web push is offered only when set (#189)
```
On Vercel the link-preview functions also read `SUPABASE_URL` / `SUPABASE_ANON_KEY` (server-side copies of the public values; they fall back to the `EXPO_PUBLIC_*` pair). The weather proxy reads `NWS_CONTACT` (a contact email or URL for the National Weather Service User-Agent; optional).

## Running the App
```bash
npx expo start          # opens Expo dev tools
npx expo start --web    # test web experience directly
```

## Routes
Always navigate with `routes.*` from `utils/routes.ts`: `router.push(routes.event(id))`, `routes.profileOf(id)`, `routes.eventFrom(id, from)`, `routes.host({ edit })`, `routes.settings('account')`, `routes.app()`. Never build `/event/${id}` strings or cast to `any` in screens. A path that arrives at runtime (notification deep link, `?from=`, post-sign-in redirect) must pass `isAppPath(path)` before `router.push(toRoute(path))`. Add a new route as a builder in `routes.ts` (and, if account-only, in `utils/authGate.ts`; if dynamic, in `public/serve.json`).

## Collaboration
- It is okay — and encouraged — to ask the user clarifying questions before starting a task when the requirements are ambiguous or a decision would significantly affect the approach.

## Every problem gets a guard, not just a fix
When something goes wrong (a bug, an outage, a slow or confusing screen, a failed job), the PR that fixes it also adds what stops it from happening again: a test, a CI check, a budget or a lint rule that would have failed before the fix (the Nov 13 snapshot crash → the upgrade check; the Nov 12 stall → the outage flow are the model). Guard the pattern, not only the instance, and say in the PR which check now catches it. Browser checks find controls by `testID`, never by their wording: `__tests__/browserFlowTestIds.test.ts` (#444) fails the PR that renames or removes a `testID` any browser flow, e2e spec or Maestro flow names (on Nov 29 #441 moved Leagues into the Filter sheet, and the deploy-skew flow, still looking for it on Events, turned `main` red).

## UI Best Practices
When implementing any UI feature, follow best practices for all three target surfaces:
- **Mobile app (iOS/Android)**: touch targets ≥44pt, gesture-friendly interactions, safe area insets via `useSafeAreaInsets`, no hover-only affordances
- **Tap targets without changing the look** (#386): `hitSlop` does nothing on the web, so a control drawn smaller than 44 pt gets a touchable that is 44 pt with the drawn control as its child: `hitV(drawn)` / `hitSquare(drawn)` (`utils/hitArea.ts`) add the padding and give it back as negative margin, so layout and look stay the same. `Chip` and `IconButton` do this themselves; the UI consistency check's `tap-target-44` rule counts what is left
- **Mobile web**: same touch target sizes, no iOS input-zoom (font-size ≥16px on inputs), `touch-action: manipulation` on interactive elements, `viewport-fit=cover` for safe areas, no double-tap zoom, but pinch zoom stays allowed (never `maximum-scale` / `user-scalable=no`)
- **Desktop web**: pointer/hover states where appropriate, keyboard navigation, sidebar layout at ≥768px breakpoint, reasonable max-width constraints so content doesn't stretch across a 27" monitor

Test each surface mentally when building. If a component behaves differently across surfaces, use `Platform.select` or `.web.tsx` file variants rather than runtime branching scattered throughout the component.

## Database / Data Fetching
- **Batch queries**: prefer one query with joins over multiple sequential round-trips. Use Supabase's embedded select syntax (`relation(columns)`) to fetch related data in a single request.
- **Select only what you need**: always specify columns explicitly. Never use `select('*')` on large tables — it wastes bandwidth and can expose columns unintentionally.
- **Go through `lib/query` / `lib/realtime`** (no hand-rolled `lastFetchedAt` refs in new code):
  - Reads: `useQuery(queryKey('event', id), fetcher, { staleMs: STALE.x })` (`STALE` windows live in `constants/cache.ts`) — module-level cache, deduped, survives unmount; a failed refetch keeps `data` and sets `error`. Add `useFocusRefetch(key)` to refetch on focus/foreground only when stale. `refetch({ force: true })` only for explicit user actions (pull-to-refresh).
  - Writes: `useMutation(fn, { onMutate, invalidates })` — `fn` must throw on a Supabase `{ error }`; optimistic changes go through `setQueryData` and return a rollback from `onMutate`. Outside a mutation, call `invalidate(prefix)` after a write.
  - Realtime: `useRealtimeChannel(topic, bindings, { onReconnect })`, never `supabase.channel()` directly. Subscribers sharing a topic must pass identical bindings; otherwise use a distinct topic.
  - Every binding is filtered (`filter: 'user_id=eq.…'`) or a private broadcast (`broadcast: true`), never an unfiltered table: Realtime checks RLS once per subscriber per change on one thread, so an app-wide `messages` subscription made each chat message cost one check per player online (Dec 6 2026). Chat now uses Broadcast: triggers send `messages.*` to each member's `user:<id>` topic and `message_reactions.*` to `chat:<conversation>` (migration `20261206040000_chat_broadcast.sql`), and `realtime.messages` lets a signed-in player listen only to their own `user:` topic and chats they belong to (`chat_topic_allowed`). `__tests__/realtimeFilters.test.ts` fails on a new unfiltered binding.
- **Fetch on demand**: don't pre-fetch data for tabs or screens the user hasn't opened yet. Fetch when the tab becomes active (`useFocusEffect` or an `activeTab` effect).
- **Avoid N+1 patterns**: if you're iterating over a list and fetching per-item, restructure to a single `IN (...)` query or an embedded join instead.
- **Long lists are cursor-paged** (Dec 2 2026): read a page at a time with `usePagedQuery(key, fetchPage, idOf)` (`hooks/usePagedQuery.ts`: every page in one cache entry, `loadMore`, `hasMore`, a refetch reloads the first page and keeps the rest) and the helpers in `utils/cursor.ts` (`limit + 1` rows ordered by a key then `id`, `pageOf`, `afterCursorFilter` for the next page, an opaque cursor). Never OFFSET (slow at depth, skips or repeats rows as new ones arrive) and never a large fixed cap that hides the rest; end the list with `LoadMore` (`components/ui`) and call `loadMore` near the bottom. SQL functions take `p_after` / `p_limit` and return `next_cursor`. `__tests__/pagination.test.ts` fails on a new `.limit()` over 25, `.range()` or `p_offset` outside a paged read (its `NOT_YET_PAGED` list only shrinks) and on an offset in a new migration. First users: Games I played (`useEventHistory`) and the inbox (`useNotifications`).
- **Count with PostgREST**: use `select('id', { count: 'exact', head: true })` for counts — don't fetch full rows just to call `.length`.

## Things to Avoid
- Don't use `react-native-pager-view` — it's native-only. The custom `Pager` component is the cross-platform replacement.
- Don't import `RefreshControl` from `react-native`: on web it is a no-op stub. Import it from `components/RefreshControl` (web pull-to-refresh lives in `RefreshControl.web.tsx` + `lib/pullGesture.ts`; a unit test enforces this). Every PR also pulls the Events feed with real touch events on a phone-sized page (`scripts/shots/pull-refresh-flow.mjs`, CI's **Browser: flows**, #490). Real phone browsers are checked by `.github/workflows/mobile-browsers.yml` (Android emulator Chrome + iOS Simulator Safari, nightly). Each run ends `OUTCOME pass | app | environment` (#424, `e2e/mobile/outcome.mjs`, checked by `outcome.check.mjs` in CI's unit job): the checks count only the feed's own read, swipes are sized in CSS pixels and checked to have reached the page, and a phone or browser that never got going is retried once on a fresh simulator or emulator; a failed check never is
- Don't hardcode colors/spacing — always use `theme.*` (no hex or `rgba(...)` literals for colors that have a token); purple text is `primaryText`, never `primary` (unreadable in dark). `__tests__/noColorLiterals.test.ts` (#443) fails on a hex or `rgb(`/`rgba(` in `app/` or `components/` outside its shrinking list; art colours the same in both themes go in `constants/` with a name (`LEGEND_RING_COLORS`, `GOLD_RING`), and a tint is a token plus an alpha suffix (`theme.colors.white + '99'`). Cards have no outline: the UI consistency check's `card-outline` rule counts outlined, shadowless cards against its baseline
- Don't write route strings or `router.push(... as any)` — use `routes.*`
- Don't put types inline in component files — add them to `types/index.ts`
- Don't use capture-phase PanResponder (`onMoveShouldSetPanResponderCapture`) for inner gesture handlers inside the tab Pager — use bubble phase so inner handlers win
- Don't add navigation logic inside reusable components — pass callbacks as props or use `useTabsShell`
- Don't hardcode the feedback email address — store it in a config constant
