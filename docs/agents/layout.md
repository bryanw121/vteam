# Project layout and database schema

On-demand notes, moved out of CLAUDE.md (Dec 9 2026) so they load only when the work touches this area. CLAUDE.md's rules still apply; this file adds the details.

## Project Layout
```
app/                         # Expo Router routes (screens compose hooks + components)
  _layout.tsx                # Root: providers, auth redirect (guest gate via utils/authGate)
  +html.tsx                  # Web document shell
  (auth)/                    # login, register, reset-password
  (app)/
    _layout.tsx              # Stack + desktop-web top bar and left rail (derives from constants/navigation)
    (tabs)/
      _layout.tsx            # Mobile bottom tab bar (four tabs)
      (main)/
        _layout.tsx          # Pager hosting the four tabs (swipe on native + web)
        index.tsx            # Events tab (calendar + feed)
        profile/index.tsx    # Profile tab
        clubs.tsx            # Clubs tab
        chat.tsx             # Chat tab (conversation list; on wide web, opens the newest chat)
      settings/              # account, friends, hosted, history, cheers, silenced, hidden, notifications, feedback, badges, metrics/ (admins)
    event/[id].tsx           # Event detail (re-exports components/event/EventDetailRoute; web loads the screen lazily)
    club/[id].tsx, club/create.tsx
    chat/[id].tsx            # Conversation
    profile/[id].tsx         # Another user's profile
    tournament/[id].tsx, tournament/create.tsx
    host.tsx                 # Create / edit event, templates
    notifications.tsx
    welcome.tsx              # Player setup after sign-up (#156): position, level, city; opened once by usePlayerSetupGate
components/
  ui/                        # Design-system primitives (see "UI primitives")
  event/ events/ host/ profile/ tournament/   # Feature components for those screens
  (top level)                # Shared widgets: Button, Input, EventCard, Pager, Toast, MessageBubble, ...
hooks/
  event/                     # useEventData, useEventAttendance, useEventComments, ... (keys.ts, derive.ts: who is in and what Join offers); rules.ts (teams, cheers, court queue, pay, recap) and four api modules, split by what loads when: api.ts (the page's reads a feed card starts early, and writeSelf, the viewer's own row: first load), setup/api.ts (product, Team pass, What to bring: shared with the host form), actions/api.ts (everything the page writes) and pay/api.ts (holds, credits, team spots): the page's own chunk (9/12)
  feed/                      # useMonthEvents (the Events feed on useQueries), useFeedRsvp; state, startup (device snapshot), fetch (batched span), previews (#343); api.ts (the span, the three queries behind it, faces on cards, waitlists) and rules.ts (months, faces, the viewer's games) (8/12)
  programs/                  # volleyball outside vteam: api.ts (Skelly's programs and sessions, "Also on": Events' first load), teams/api.ts (Find a team) and rules.ts (what a session link shows, how often scores refresh, what a program card's link says) (10/12, 12/12)
  tournament/                # api.ts + useTournamentData / useTournamentActions; rules.ts (solo sign-ups, Make teams, which Overview cards show: 12/12)
  chat/                      # api.ts (the list, read marks, DMs, blocked people) and rules.ts; room/api.ts (one room's messages, reactions, pictures, mentions, games sent in it), apart so it stays out of the first load (7/12)
  club/ profile/ friends/ history/ notifications/ place/ host/ settings/ accounts/ places/ cities/   # api.ts: their Supabase calls (accounts: sign-in, sign-up, password reset; refactor 2/12 took every screen off lib/supabase; places: the venue picker's places-proxy calls, 3/12; club: every club call, with rules.ts for the viewer's standing and polls, 4/12; profile: own and other profiles, cheers, points, badges, reports; friends: friendships, requests, played with, friends going; history: Games I played and hosted, paged, apart so its code stays out of the first load, 5/12; notifications: the inbox, marking read and push tokens, with the private settings row in settings, 6/12)
  metrics/                   # useMetricsPanels: one hook per Admin metrics tab, called by the screen while that tab is open; the panels only draw (11/12)
  (top level)                # One hook per concern: useMyProfile, useMonthEvents, useConversations, useMessages, ...
lib/
  query.ts                   # useQuery / useMutation / invalidate / setQueryData (module-level cache)
  realtime.ts                # useRealtimeChannel (ref-counted channel registry)
  supabase.ts                # createClient (the only client)
  env.ts, sentry.ts, sessionUser.ts, ...
contexts/                    # session.tsx (the one auth listener), tabs.ts (pager/shell state), webNav.ts
constants/
  theme.ts                   # Design tokens (colors, gradients, spacing, font, radius, shadow)
  styles.ts                  # Shared StyleSheet (`shared.*`)
  navigation.ts              # TABS, CREATE_MENU, tab helpers: the only definition of the tab bar
  layout.ts                  # BREAKPOINTS
  cache.ts                   # STALE windows
  selects.ts                 # PostgREST select fragments
  copy.ts, tournamentCopy.ts # User-facing strings and labels
  index.ts                   # Barrel: import { theme, shared, STALE, ... } from constants
types/
  database.ts                # GENERATED from the live schema: do not edit by hand
  index.ts                   # App types derived from it
utils/
  routes.ts                  # routes.* builders, isAppPath, toRoute
  authGate.ts                # Which paths need an account; post-sign-in redirect
  index.ts                   # Date and formatting helpers (cleanDate, formatEventDate, ...)
e2e/, __tests__/, supabase/ (functions + migrations), scripts/, docs/
```
## Database Schema
The schema lives in Supabase; `types/database.ts` is generated from it
(`supabase gen types`) and is the source of truth for tables, columns, views and RPC
signatures. Regenerate it after every schema change; never hand-edit it. Key domain tables:

- **profiles**: one row per user (auto-created on signup); public columns are in `PROFILE_BRIEF_SELECT`
- **events** / **event_attendees** (and the `event_attendees_attending` / `_waitlisted` views) / **event_guests** / **event_cohosts** / **event_comments** / **event_tags** + **tags** / **event_court_queues** (open-play rotation, #333)
- **user_event_templates**: saved host templates
- **external_sessions**: sessions from other Austin venues (read-only here)
- **external_programs**: leagues and tournaments run outside vteam, from Schelagg (read-only here)
- **clubs** / **club_members** / **club_posts** (+ comments, likes)
- **conversations** / **conversation_members** / **messages** / **message_reactions** / **chat_silences**
- **tournaments** and its children (`tournament_teams`, `_team_members`, `_matches`, `_pools`, `_rules`, `_prizes`, invitations, join requests, comments)
- **cheers**, **user_badges**, **notifications**, **push_tokens**, **feedback_submissions**
- **friend_requests** / **friendships** (see "Friends")
- **app_events**: insert-only usage metrics (see "Usage metrics"); **app_events_daily**: their per-day totals, kept forever

Also **user_settings** (private per-user settings: home city, seen banners, reminder lead time, notification switches, what they hid from the feed), **event_reminder_log** (service-only reminder dedupe), **app_admins** and **event_attendee_denials** (see "Private data stays off public rows").

Custom RPCs include `get_my_conversations`,
`get_event_card_attendee_previews`, `get_feed_span` (the Events feed for a date range in one call; `useMonthEvents` falls back to separate queries if it is missing), `mark_conversation_read`, `mark_notification_read`.

## Layers: UI apart from business logic (Dec 11 2026)
Changing a component must never change business logic, and changing a rule must never mean editing a component. Four layers, one direction:

| Layer | Holds | May not |
| --- | --- | --- |
| `app/` screens | wiring: pick hooks, pass data and callbacks to components, navigate | call Supabase |
| `hooks/<area>/use*.ts` | view-model: `lib/query` over the api and the rules, plain state and actions, toasts | call Supabase directly (new code) |
| `hooks/<area>/api.ts` | every Supabase call for the area: explicit columns, throws on `{ error }`, typed results (model: `hooks/tournament/api.ts`) | hold rules or React |
| `hooks/<area>/rules.ts` | pure business rules (who can join, prices, statuses, what a viewer may do), unit-tested | import React, react-native or `lib/supabase` |
| `components/` | rendering: props in, callbacks out | import `lib/supabase`, `lib/query`, `lib/realtime`, `lib/toast`, `expo-router` or a data hook |

Only `hooks/**/api.ts`, `lib/supabase.ts`, `lib/realtime.ts` and `contexts/session.tsx` import `lib/supabase`. `__tests__/layers.test.ts` enforces this: the files that broke a rule on Dec 11 2026 sit in its shrink-only lists (`SUPABASE_IMPORTERS`, `COMPONENTS_WITH_DATA`); a new file that breaks one fails, and a file you fix comes off its list in the same PR. A "data hook" is any `hooks/` file that imports `lib/supabase`, `lib/query`, `lib/realtime` or `lib/toast`, directly or through another hooks file. The move happens one area per PR, each a pure move with 0 changed screens and the same requests (`ideas/refactor-plan.md` on the `ideas` branch).

A component that holds a flow gets its data and its sending from the screen (11/12): `ReportSheet` takes `useReportSheet()` (send, block when asked, the toast on failure), and the host form's `PayProductSheet` takes `usePayProductPicker()` (the store and its products, read only while the sheet is open), called by `PriceSection`. A sheet in its own web chunk gets its hook from its chunk entry, inside that chunk: `SendGameSheetSlot` loads `SendGameSheetChunk`, which hands `useSendGameSheet` (chats, search, sending) to `SendGameSheet`, so none of it reaches `__common`; the entry is the guard's one listed wiring exception.
