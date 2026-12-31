# Frontend/backend request, response, and data model

The human-written explanation was reviewed against `main` at commit `c70ead2`.
The generated inventory later in this file is refreshed from the checked-out
code by `npm run docs:update` and enforced by CI.

This document describes the contracts that are visible in this repository. It
does **not** claim that the checked-in migrations reproduce the live Supabase
project: the migration folder is known to be incomplete, so the live database
must be checked before changing a table, policy, trigger, or function.

## Start here

| If you want to… | Read… |
|---|---|
| Understand the system in two minutes | [Architecture at a glance](#architecture-at-a-glance) |
| See the shape of a Supabase request and response | [What a request and response look like](#what-a-request-and-response-look-like) |
| Follow a feature end to end | [Main request flows](#main-request-flows) |
| Find every table, RPC, auth, Realtime, Storage, model, or constrained value currently referenced by code | [Generated code inventory](#generated-code-inventory) |
| Check known type/schema hazards before backend work | [Known contract gaps](#known-contract-gaps-to-resolve-before-schema-work) |

The prose and diagrams are deliberately written for humans. The repetitive
inventory is generated and committed in this same file so GitHub renders one
readable source of truth. Run:

```bash
npm run docs:update   # rewrite the generated inventory after code changes
npm run docs:check    # verify it is already current; CI runs this on every PR
```

CI does not make a follow-up commit after merge. It blocks the PR before merge
if the inventory is stale, so code and its documentation land atomically.

## Architecture at a glance

vteam does not have a conventional application API with controllers and DTOs.
The Expo/React Native frontend usually calls Supabase directly with
`@supabase/supabase-js`. The public project URL and anon key create the client;
after sign-in, Supabase attaches the user's JWT and PostgreSQL Row Level
Security (RLS) decides what that user may read or change
([`lib/supabase.ts:6`](../lib/supabase.ts#L6),
[`lib/supabase.ts:17`](../lib/supabase.ts#L17)).

```mermaid
flowchart LR
  UI[Expo Router screens / components] --> H[hooks and utilities]
  UI --> S[Supabase JS client]
  H --> S
  S --> A[Supabase Auth]
  S --> P[PostgREST tables and views]
  S --> R[PostgreSQL RPC functions]
  S --> RT[Realtime channels]
  S --> ST[Supabase Storage]
  S --> EF[Supabase Edge Functions]
  P --> DB[(PostgreSQL + RLS)]
  R --> DB
  RT --> DB
  ST --> OBJ[(Object storage)]
  EF --> GP[Google Places]
  DB -. messages INSERT webhook .-> PUSH[send-chat-push Edge Function]
  PUSH --> EXPO[Expo Push API]
  UI -. Sentry envelope .-> VT[Vercel /api/tunnel]
  VT --> SENTRY[Sentry]
```

The server-only exceptions are:

- `places-proxy`, which accepts a small JSON request and keeps the Google Maps
  key off the client
  ([`components/LocationPickerField.tsx:73`](../components/LocationPickerField.tsx#L73),
  [`supabase/functions/places-proxy/index.ts:35`](../supabase/functions/places-proxy/index.ts#L35));
- `send-chat-push`, which receives a database webhook after a message insert,
  uses the service role to find recipients, and calls Expo Push
  ([`supabase/functions/send-chat-push/index.ts:1`](../supabase/functions/send-chat-push/index.ts#L1));
- `/api/tunnel`, a Vercel function that validates and forwards Sentry envelopes
  ([`api/tunnel.ts:5`](../api/tunnel.ts#L5)).

### Why the venue picker calls Places the way it does

Google Places is the only metered third-party API in the app, so the client
side of `places-proxy` is shaped around *not* spending it. Five deliberate
mechanisms, all in
[`components/LocationPickerField.tsx`](../components/LocationPickerField.tsx):

1. **A session token per modal open.** Autocomplete requests and the closing
   Place Details lookup share one `sessiontoken`, so Google bills the whole
   search as a single session instead of per keystroke. A fresh token is minted
   on each open, and the token is spent by the Details call on selection.
2. **A three-character floor and a 600ms debounce.** Nothing reaches the
   network until the query is worth running, which collapses a typed venue name
   into roughly one request.
3. **A two-layer cache.** A module-level `Map` for the session and a 24h
   `AsyncStorage` entry keyed `gmaps:<v>:<query>` across launches. A cache hit
   returns predictions without a request *and* without consuming the session
   token.
4. **Recent and common venues are answered locally.** Re-picking a venue the
   host has used before, or one of the `LOCATIONS` constants, resolves from
   state with zero Places traffic — which is the dominant case for a club that
   plays the same gyms every week.
5. **`fields=geometry` on Details.** The narrowest Basic-Data field set, so the
   closing call stays in the cheapest tier.

Note that `latitude`/`longitude` are currently **write-only**: they are stored
and round-tripped through the host form, but nothing reads them — "Show in
Maps" builds a text query from `location` instead
([`components/event/DetailsTab.tsx:22`](../components/event/DetailsTab.tsx#L22)).
The Details call is kept anyway because it fires once per *saved event* rather
than per keystroke, so its volume is negligible, and dropping it would discard
the coordinates that a future distance sort or map view would need.

## What a request and response look like

| Interface | Request shape | Response shape | Contract location |
|---|---|---|---|
| Auth | `supabase.auth.<operation>(payload)` | Supabase `{ data, error }`; session changes also arrive through `onAuthStateChange` | [`app/(auth)/login.tsx:98`](../app/%28auth%29/login.tsx#L98), [`lib/socialAuth.ts:11`](../lib/socialAuth.ts#L11), [`hooks/useAuth.ts:15`](../hooks/useAuth.ts#L15) |
| Table/view read | `.from(table).select(projection)` plus filters, ordering, range, or count options | `{ data, error, count, status, ... }`; `data` is an array unless `.single()`/`.maybeSingle()` is used | [`hooks/feed/useMonthEvents.ts`](../hooks/feed/useMonthEvents.ts), [`hooks/useNotifications.ts:29`](../hooks/useNotifications.ts#L29) |
| Table write | `.insert()`, `.upsert()`, `.update()`, or `.delete()`; append `.select()` only when returned rows are needed | Metadata/error only by default; inserted/updated rows when followed by `.select()` | [`app/(app)/host.tsx:276`](../app/%28app%29/host.tsx#L276), [`hooks/useMessages.ts:180`](../hooks/useMessages.ts#L180) |
| Database RPC | `supabase.rpc(name, namedArguments?)` | Function-specific `data` plus `error` | [`hooks/useConversations.ts:14`](../hooks/useConversations.ts#L14), [`utils/eventCardPreviews.ts:23`](../utils/eventCardPreviews.ts#L23) |
| Realtime | `.channel().on('postgres_changes', filter, callback).subscribe()` | Change payload (`new`/`old` rows); the app often re-fetches a fully joined row after receiving it | [`hooks/useMessages.ts:82`](../hooks/useMessages.ts#L82), [`hooks/useConversations.ts:48`](../hooks/useConversations.ts#L48) |
| Storage | bucket-scoped `upload`, `remove`, `getPublicUrl`, or signed URL operations | `{ data, error }`; database rows store an object path or URL | [`hooks/useMessages.ts:258`](../hooks/useMessages.ts#L258), [`constants/storage.ts:1`](../constants/storage.ts#L1) |
| Edge Function | `supabase.functions.invoke(name, { body })` | Parsed response body as `data` plus `error` | [`components/LocationPickerField.tsx:73`](../components/LocationPickerField.tsx#L73) |

PostgREST projections are also response schemas. For example, a relationship
selection such as `profiles!events_created_by_fkey (...)` produces a nested
`profiles` object, while `event_attendees_attending(count)` produces a
one-element count array. Aliases such as
`my_attendance:event_attendees_attending(user_id)` become response property
names. The canonical event-card projection is centralized in
[`constants/events.ts:92`](../constants/events.ts#L92), and the matching joined
response is `EventWithDetails`
([`types/index.ts:253`](../types/index.ts#L253)).

The TypeScript types are handwritten assertions about those response shapes;
there is no generated Supabase `Database` type parameter on `createClient`.
Many call sites therefore cast returned rows with `as`, `as unknown as`, or
`any`. TypeScript validates use after the cast, but it cannot prove the live
database returned the claimed shape.

## Main request flows

### Authentication and session

```mermaid
sequenceDiagram
  participant Screen as Login/register screen
  participant Auth as Supabase Auth
  participant DB as Postgres
  participant App as Auth hook/router
  Screen->>DB: get_email_by_username(username), when login uses username
  DB-->>Screen: email or null
  Screen->>Auth: signInWithPassword / signUp / OAuth / OTP
  Auth-->>Screen: user, session, or error
  Auth-->>App: onAuthStateChange(session)
  App->>DB: profile reads under the user's JWT and RLS
```

- Password login optionally resolves a username through
  `get_email_by_username(p_username)` and then calls
  `signInWithPassword({ email, password })`
  ([`app/(auth)/login.tsx:103`](../app/%28auth%29/login.tsx#L103)).
- Registration checks `profiles.username`, calls `auth.signUp`, and updates the
  trigger-created profile with names
  ([`app/(auth)/register.tsx:55`](../app/%28auth%29/register.tsx#L55)).
- OAuth supports authorization-code or access/refresh-token callbacks; native
  Apple login can exchange an identity token directly
  ([`lib/socialAuth.ts:11`](../lib/socialAuth.ts#L11),
  [`lib/socialAuth.ts:66`](../lib/socialAuth.ts#L66)).
- The session is persisted in AsyncStorage on client platforms. Static web
  export uses no-op storage and does not persist a server-render session
  ([`lib/supabase.ts:9`](../lib/supabase.ts#L9)).

### Event lists and event detail

```mermaid
sequenceDiagram
  participant UI as Events screen
  participant Hook as useMonthEvents
  participant REST as PostgREST
  participant RPC as get_event_card_attendee_previews
  UI->>Hook: mount, select month, or refresh
  Hook->>REST: events + host + counts + tags + club + viewer RSVP
  REST-->>Hook: EventWithDetails[] without avatar previews
  Hook-->>UI: date-ordered cards (painted immediately)
  Hook->>RPC: p_event_ids: uuid[]
  RPC-->>Hook: up to 3 attendee profiles per event
  Hook-->>UI: same cards with avatar previews
```

- The feed paints as soon as the event rows arrive; at most three attendee
  previews per event follow from a second RPC and are merged into the cached
  month only if no newer fetch replaced it meanwhile
  ([`hooks/feed/useMonthEvents.ts`](../hooks/feed/useMonthEvents.ts),
  [`hooks/feed/api.ts`](../hooks/feed/api.ts)). The
  preview RPC is `SECURITY INVOKER`, so it retains the caller's database
  permissions
  ([`supabase/migrations/20260811030000_event_card_attendee_previews_rpc.sql:2`](../supabase/migrations/20260811030000_event_card_attendee_previews_rpc.sql#L2)).
- `useMonthEvents` performs the event and tournament reads in parallel over a
  month span, normalizes tournaments into the `EventWithDetails` card shape, and
  marks them with the UI-only `_isTournament` flag
  ([`hooks/feed/api.ts`](../hooks/feed/api.ts),
  [`hooks/feed/fetch.ts`](../hooks/feed/fetch.ts)).
- `events.event_date` is an instant, but calendars group it by the viewer's
  local day. Suffix-less PostgREST timestamps are interpreted as UTC before
  `eventLocalDateKey` derives the shared `YYYY-MM-DD` key used by dots and
  feed sections; month queries use local-midnight boundaries converted to ISO
  instants
  ([`utils/index.ts:170`](../utils/index.ts#L170),
  [`utils/index.ts:193`](../utils/index.ts#L193),
  [`utils/monthKeys.ts:19`](../utils/monthKeys.ts#L19)).
- Event detail fetches the event, creator, full attendee/profile rows, and tags.
  It then fetches comments plus guests/cohosts in additional requests
  ([`app/(app)/event/[id].tsx:464`](../app/%28app%29/event/%5Bid%5D.tsx#L464)).
- Creating or editing an event is a client-orchestrated series of writes:
  `events`, then `event_tags`, optionally `user_event_templates`, plus waitlist
  updates on capacity changes
  ([`app/(app)/host.tsx:270`](../app/%28app%29/host.tsx#L270)). These steps are not
  wrapped in one database transaction, so a later failure can leave an earlier
  write committed. On edit, tag writes are narrowed to the difference between
  the loaded database set and current form selection: additions are inserted,
  removals target only dropped IDs, and an unchanged set performs no tag write.
  If removal fails after additions land, the client compensates by deleting
  those additions before showing the partial-save warning; a failed
  compensation is reported as an uncertain tag state rather than as unchanged
  ([`app/(app)/host.tsx:327`](../app/%28app%29/host.tsx#L327),
  [`utils/index.ts:471`](../utils/index.ts#L471)).
- Price has separate form and persistence contracts. `CreateEventForm.priceText`
  preserves in-progress decimal input as text; the submit boundary sanitizes
  and converts it once to the `events.price` number, rounded to cents, with
  empty or zero represented as `null`. Response formatting then renders
  fractional values with two decimal places
  ([`types/index.ts:305`](../types/index.ts#L305),
  [`utils/index.ts:171`](../utils/index.ts#L171),
  [`utils/index.ts:190`](../utils/index.ts#L190),
  [`app/(app)/host.tsx:278`](../app/%28app%29/host.tsx#L278)).

The event entity cluster is:

```mermaid
erDiagram
  PROFILE ||--o{ EVENT : creates
  PROFILE ||--o{ EVENT_ATTENDEE : joins
  EVENT ||--o{ EVENT_ATTENDEE : has
  EVENT ||--o{ EVENT_GUEST : has
  PROFILE ||--o{ EVENT_GUEST : adds
  EVENT ||--o{ EVENT_COHOST : delegates
  PROFILE ||--o{ EVENT_COHOST : cohosts
  EVENT ||--o{ EVENT_COMMENT : discusses
  PROFILE ||--o{ EVENT_COMMENT : authors
  EVENT_COMMENT o|--o{ EVENT_COMMENT : replies
  EVENT ||--o{ CHEER : recognizes
  PROFILE ||--o{ CHEER : gives
  PROFILE ||--o{ CHEER : receives
  EVENT ||--o{ EVENT_TAG : categorized_by
  TAG ||--o{ EVENT_TAG : categorizes
  CLUB o|--o{ EVENT : owns
```

### Profiles and cheers

- The own-profile screen loads the signed-in `profiles` row and an exact,
  head-only count of `cheers` rows where that profile is the receiver in
  parallel. Pull-to-refresh repeats both the profile and Cheers reads; a failed
  count refresh retains the last known value instead of replacing it with a
  misleading zero. The same receiver relationship drives the existing Cheers
  detail screen, so the card total and detail total share one database contract
  ([`app/(app)/(tabs)/(main)/profile/index.tsx`](../app/%28app%29/%28tabs%29/%28main%29/profile/index.tsx),
  [`app/(app)/(tabs)/settings/cheers.tsx`](../app/%28app%29/%28tabs%29/settings/cheers.tsx)).

### Clubs

Club screens use direct PostgREST reads and writes:

- `clubs` belongs to a `major_cities` row and has many `club_members`; the
  creator is inserted as an owner by a database trigger
  ([`types/index.ts:337`](../types/index.ts#L337),
  [`supabase/migrations/20260419120000_club_creation_and_location.sql:20`](../supabase/migrations/20260419120000_club_creation_and_location.sql#L20)).
- A club has events and a feed of `club_posts`; posts have `club_post_likes` and
  `club_post_comments`. The checked-in RLS policies allow members to read and
  interact while only owners create posts
  ([`supabase/migrations/20260421120000_club_posts.sql:47`](../supabase/migrations/20260421120000_club_posts.sql#L47)).
- Club images are uploaded to `club-avatars`; the database stores their object
  path
  ([`app/(app)/club/[id].tsx:257`](../app/%28app%29/club/%5Bid%5D.tsx#L257)).

```mermaid
erDiagram
  MAJOR_CITY ||--o{ CLUB : locates
  PROFILE ||--o{ CLUB : creates
  CLUB ||--o{ CLUB_MEMBER : has
  PROFILE ||--o{ CLUB_MEMBER : joins
  CLUB ||--o{ CLUB_POST : publishes
  PROFILE ||--o{ CLUB_POST : authors
  CLUB_POST ||--o{ CLUB_POST_LIKE : receives
  PROFILE ||--o{ CLUB_POST_LIKE : gives
  CLUB_POST ||--o{ CLUB_POST_COMMENT : has
  PROFILE ||--o{ CLUB_POST_COMMENT : authors
```

### Chat

- The conversation list is not assembled in the client. The frontend invokes
  `get_my_conversations()` and casts its result to `ConversationRow[]`; that row
  includes the last message, unread count, other DM member, or club identity
  ([`hooks/useConversations.ts:14`](../hooks/useConversations.ts#L14),
  [`types/index.ts:480`](../types/index.ts#L480)).
- Opening a DM invokes `find_or_create_dm(other_user_id)` and expects one
  conversation UUID
  ([`app/(app)/(tabs)/(main)/chat.tsx:193`](../app/%28app%29/%28tabs%29/chat.tsx#L193)).
- A message page fetches 40 messages at a time with sender and reaction embeds,
  then separately fetches referenced reply messages to avoid an ambiguous
  self-join
  ([`hooks/useMessages.ts:6`](../hooks/useMessages.ts#L6),
  [`hooks/useMessages.ts:17`](../hooks/useMessages.ts#L17)).
- Sending inserts a `messages` row and asks PostgREST to return the joined
  `MessageWithDetails` projection. An optimistic `_sending` row exists only in
  client memory until confirmation
  ([`hooks/useMessages.ts:137`](../hooks/useMessages.ts#L137),
  [`types/index.ts:524`](../types/index.ts#L524)).
- Realtime `messages` and `message_reactions` changes update or re-fetch client
  state. `mark_conversation_read(p_conversation_id)` updates server-side read
  state
  ([`hooks/useMessages.ts:88`](../hooks/useMessages.ts#L88),
  [`hooks/useMessages.ts:292`](../hooks/useMessages.ts#L292)).
- Image messages upload to the public `chat-images` bucket and store the public
  URL in `messages.image_url`
  ([`hooks/useMessages.ts:258`](../hooks/useMessages.ts#L258)).
- A message insert can independently trigger the `send-chat-push` database
  webhook. That service-role flow does not participate in the frontend insert
  response; push delivery is asynchronous and best-effort.

```mermaid
erDiagram
  CONVERSATION ||--o{ CONVERSATION_MEMBER : includes
  PROFILE ||--o{ CONVERSATION_MEMBER : participates
  CLUB o|--o| CONVERSATION : owns
  CONVERSATION ||--o{ MESSAGE : contains
  PROFILE ||--o{ MESSAGE : sends
  MESSAGE o|--o{ MESSAGE : replies_to
  MESSAGE ||--o{ MESSAGE_REACTION : receives
  PROFILE ||--o{ MESSAGE_REACTION : reacts
  PROFILE ||--o{ CHAT_SILENCE : configures
  PROFILE ||--o{ CHAT_SILENCE : is_hidden
  PROFILE ||--o{ PUSH_TOKEN : registers
```

`Conversation` and `ConversationMember` raw-row types are notably absent from
`types/index.ts`; the principal client contract is the RPC response
`ConversationRow`.

### Notifications and badges

- The inbox reads at most 80 `notifications` rows. The unread badge uses an
  exact, `head: true` count so row bodies are not downloaded
  ([`hooks/useNotifications.ts:23`](../hooks/useNotifications.ts#L23),
  [`hooks/useNotifications.ts:38`](../hooks/useNotifications.ts#L38)).
- `mark_notification_read` and `mark_all_notifications_read` are
  security-definer RPCs that still scope updates to `auth.uid()`
  ([`supabase/migrations/20260402120000_notifications_inbox.sql:97`](../supabase/migrations/20260402120000_notifications_inbox.sql#L97)).
- Checked-in triggers fan out event announcements, material event changes,
  cancellations, and waitlist promotions into inbox rows
  ([`supabase/migrations/20260402120100_notifications_triggers.sql:7`](../supabase/migrations/20260402120100_notifications_triggers.sql#L7)).
- Badge qualification is currently client-orchestrated: the utility reads
  attendance/events/cheers, plans awards, inserts or updates `user_badges`, and
  inserts badge notifications
  ([`utils/badges.ts:25`](../utils/badges.ts#L25),
  [`utils/badges.ts:178`](../utils/badges.ts#L178)).
- Notification preferences are JSON in `profiles.notification_prefs`, keyed by
  notification type and channel (`in_app` or `push`)
  ([`types/index.ts:69`](../types/index.ts#L69)).

### Tournaments

Tournament creation inserts the parent `tournaments` row and then its
one-to-one `tournament_rules` row; this is another client-orchestrated,
non-transactional sequence
([`app/(app)/tournament/create.tsx:668`](../app/%28app%29/tournament/create.tsx#L668)).
Tournament detail then loads the parent/rules/prizes in parallel and separately
loads teams, members, invitations, join requests, discussion, pools, matches,
and sets as the screen needs them
([`app/(app)/tournament/[id].tsx:168`](../app/%28app%29/tournament/%5Bid%5D.tsx#L168)).

```mermaid
erDiagram
  CLUB ||--o{ TOURNAMENT : hosts
  PROFILE ||--o{ TOURNAMENT : creates
  TOURNAMENT ||--|| TOURNAMENT_RULES : has
  TOURNAMENT ||--o{ TOURNAMENT_TEAM : registers
  TOURNAMENT_TEAM ||--o{ TOURNAMENT_TEAM_MEMBER : rosters
  PROFILE ||--o{ TOURNAMENT_TEAM_MEMBER : joins
  TOURNAMENT ||--o{ TOURNAMENT_POOL : divides
  TOURNAMENT_POOL ||--o{ TOURNAMENT_POOL_TEAM : assigns
  TOURNAMENT_TEAM ||--o{ TOURNAMENT_POOL_TEAM : placed_in
  TOURNAMENT ||--o{ TOURNAMENT_MATCH : schedules
  TOURNAMENT_MATCH ||--o{ TOURNAMENT_SET : scores
  TOURNAMENT ||--o{ TOURNAMENT_COMMENT : discusses
  TOURNAMENT ||--o{ TOURNAMENT_PRIZE : awards
  TOURNAMENT_TEAM ||--o{ TOURNAMENT_TEAM_INVITATION : invites
  TOURNAMENT_TEAM ||--o{ TOURNAMENT_TEAM_JOIN_REQUEST : receives
```

### Proxied and asynchronous external calls

These are the only bespoke HTTP request/response contracts in the repository:

| Path | Inbound request | Outbound request | Response to caller |
|---|---|---|---|
| `places-proxy` autocomplete | `POST { action: 'autocomplete', input, sessiontoken }` through `functions.invoke` | Google Places autocomplete query, restricted to the US and biased toward Austin. No `types` filter, so both named establishments and street addresses come back | Google JSON; the component reads `predictions[]` with `place_id`, `description`, `types`, and `structured_formatting` |
| `places-proxy` details | `POST { action: 'details', place_id, sessiontoken }` | Google Place Details query for `geometry` | Google JSON; the component reads `result.geometry.location.{lat,lng}` |
| `send-chat-push` | Database webhook `POST` whose `record` has message `id`, `conversation_id`, `sender_id`, `content`, and `image_url` | One Expo Push message per recipient token | Plain-text `OK`, `No recipients`, or `No tokens`; this response goes to the webhook, not the app |
| `/api/tunnel` | Raw Sentry envelope in an HTTP `POST` | Same envelope to the `sentry.io` project encoded by its DSN | Empty response with the upstream status; invalid envelopes/hosts return 400 and non-POST methods return 405 |
| `/event/<uuid>` → `/api/event-page` | `GET`/`HEAD` from a person or a link-preview crawler (vercel.json route, after `handle: filesystem`) | PostgREST with the anon key: `events?select=EVENT_PREVIEW_COLUMNS&id=eq.<id>` plus `HEAD` counts of `event_attendees_attending` and `event_guests_attending` | `dist/index.html` with `<title>`, `og:*`, `twitter:*` injected in the head (escaped; body unchanged), `s-maxage=300, stale-while-revalidate=600`; unknown id or read failure → generic vteam tags |
| `/api/og/event?id=<uuid>` | `GET` from a crawler following `og:image` | Same anon reads; fonts from `/og-fonts/*.ttf` on the same deployment | 1200×630 PNG card (time, date, title, place, price, spots / Cancelled / Ended); no or unknown id → generic card |

The exact Places bodies and parsed response fields are declared in
[`components/LocationPickerField.tsx:14`](../components/LocationPickerField.tsx#L14)
and validated/routed in
[`supabase/functions/places-proxy/index.ts:35`](../supabase/functions/places-proxy/index.ts#L35).
The push webhook payload starts at
[`supabase/functions/send-chat-push/index.ts:23`](../supabase/functions/send-chat-push/index.ts#L23),
and the Sentry forwarding contract is implemented in
[`api/tunnel.ts:5`](../api/tunnel.ts#L5).

## Model catalog

The canonical frontend model file is [`types/index.ts`](../types/index.ts). Its
types fall into four groups:

| Kind | Models | Meaning |
|---|---|---|
| Database row | `Profile`, `Event`, `EventAttendee`, `EventComment`, `EventGuest`, `EventCohost`, `Cheer`, `Tag`, `UserEventTemplate`, `MajorCity`, `Club`, `ClubMember`, club post models, `Notification`, `Message`, `MessageReaction`, `ChatSilence`, `UserBadge`, and tournament models | Intended to mirror one persisted table row. Optional properties often represent columns added after the original model. |
| Joined/query response | `EventWithDetails`, `EventAttendeeWithProfile`, `EventCommentWithAuthor`, `ClubWithDetails`, `ClubPostWithFeed`, `ConversationRow`, `MessageWithDetails`, `ChatSilenceWithProfile`, `TournamentCommentWithAuthor`, `TournamentTeamWithRoster` | Match a particular PostgREST projection or RPC, including nested relationship aliases and aggregates. |
| Form/request | `CreateEventForm`, `TournamentDraft`, `LocationValue` | Local UI state. Dates may be `Date` objects and names may be camelCase; submit handlers convert them to database columns/ISO strings. |
| Derived/UI-only | `AttendanceStatus`, `TeamAssignment`; `_isTournament`, `_sending`, `attendee_previews`, and `my_attendance` fields | Calculated or transient state that must never be assumed to be a database column. |

<!-- BEGIN GENERATED: code-inventory -->
## Generated code inventory

> Do not edit this section by hand. Run `npm run docs:update` and commit the
> result. CI runs `npm run docs:check` and blocks a merge if it is stale.

This inventory is generated from the repository's TypeScript and SQL. It is the
fast lookup layer; the surrounding prose explains intent and relationships.

### Direct table and view calls

<details>
<summary>65 tables/views referenced by code</summary>

| Table or view | Frontend/server call sites |
|---|---|
| `ad_banners` | [`lib/startupConfig.ts`](../lib/startupConfig.ts) |
| `app_admins` | [`supabase/functions/generate-badge-art/index.ts`](../supabase/functions/generate-badge-art/index.ts) |
| `app_config` | [`lib/startupConfig.ts`](../lib/startupConfig.ts) |
| `app_events` | [`lib/analytics.ts`](../lib/analytics.ts) |
| `badge_art` | [`hooks/profile/api.ts`](../hooks/profile/api.ts)<br>[`supabase/functions/generate-badge-art/index.ts`](../supabase/functions/generate-badge-art/index.ts) |
| `chat_silences` | [`hooks/chat/api.ts`](../hooks/chat/api.ts)<br>[`supabase/functions/send-chat-push/handler.ts`](../supabase/functions/send-chat-push/handler.ts) |
| `cheers` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts)<br>[`hooks/profile/api.ts`](../hooks/profile/api.ts) |
| `club_members` | [`hooks/chat/room/api.ts`](../hooks/chat/room/api.ts)<br>[`hooks/club/api.ts`](../hooks/club/api.ts)<br>[`hooks/host/useHostContext.ts`](../hooks/host/useHostContext.ts)<br>[`hooks/tournament/useTournamentDraft.ts`](../hooks/tournament/useTournamentDraft.ts)<br>[`supabase/functions/squarespace-store/handler.ts`](../supabase/functions/squarespace-store/handler.ts) |
| `club_poll_options` | [`hooks/club/api.ts`](../hooks/club/api.ts) |
| `club_post_comments` | [`hooks/club/api.ts`](../hooks/club/api.ts) |
| `club_post_likes` | [`hooks/club/api.ts`](../hooks/club/api.ts) |
| `club_posts` | [`hooks/club/api.ts`](../hooks/club/api.ts) |
| `clubs` | [`hooks/club/api.ts`](../hooks/club/api.ts) |
| `conversation_members` | [`supabase/functions/send-chat-push/handler.ts`](../supabase/functions/send-chat-push/handler.ts) |
| `conversations` | [`hooks/chat/api.ts`](../hooks/chat/api.ts)<br>[`supabase/functions/send-chat-push/handler.ts`](../supabase/functions/send-chat-push/handler.ts) |
| `event_attendee_denials` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) |
| `event_attendees` | [`hooks/chat/room/api.ts`](../hooks/chat/room/api.ts)<br>[`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts)<br>[`hooks/event/api.ts`](../hooks/event/api.ts)<br>[`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts)<br>[`hooks/feed/api.ts`](../hooks/feed/api.ts) |
| `event_cohosts` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts)<br>[`hooks/event/api.ts`](../hooks/event/api.ts)<br>[`hooks/event/offline/api.ts`](../hooks/event/offline/api.ts) |
| `event_comments` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts)<br>[`hooks/event/api.ts`](../hooks/event/api.ts) |
| `event_court_queues` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) |
| `event_guests` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts)<br>[`hooks/event/api.ts`](../hooks/event/api.ts)<br>[`hooks/event/offline/api.ts`](../hooks/event/offline/api.ts)<br>[`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) |
| `event_guests_attending` | [`hooks/event/api.ts`](../hooks/event/api.ts) |
| `event_payment_holds` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts)<br>[`supabase/functions/squarespace-sync/handler.ts`](../supabase/functions/squarespace-sync/handler.ts) |
| `event_payment_links` | [`hooks/event/setup/api.ts`](../hooks/event/setup/api.ts) |
| `event_payments` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) |
| `event_team_passes` | [`hooks/event/setup/api.ts`](../hooks/event/setup/api.ts) |
| `events` | [`hooks/chat/room/api.ts`](../hooks/chat/room/api.ts)<br>[`hooks/club/api.ts`](../hooks/club/api.ts)<br>[`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts)<br>[`hooks/event/api.ts`](../hooks/event/api.ts)<br>[`hooks/event/offline/api.ts`](../hooks/event/offline/api.ts)<br>[`hooks/feed/api.ts`](../hooks/feed/api.ts)<br>+7 more files |
| `external_programs` | [`hooks/programs/api.ts`](../hooks/programs/api.ts) |
| `external_sessions` | [`hooks/feed/api.ts`](../hooks/feed/api.ts)<br>[`hooks/place/api.ts`](../hooks/place/api.ts)<br>[`hooks/programs/api.ts`](../hooks/programs/api.ts)<br>[`utils/alsoOnQuery.ts`](../utils/alsoOnQuery.ts) |
| `feedback_submissions` | [`hooks/settings/api.ts`](../hooks/settings/api.ts)<br>[`supabase/functions/send-feedback-email/handler.ts`](../supabase/functions/send-feedback-email/handler.ts) |
| `friend_requests` | [`hooks/friends/api.ts`](../hooks/friends/api.ts) |
| `friendships` | [`hooks/friends/api.ts`](../hooks/friends/api.ts) |
| `major_cities` | [`hooks/cities/api.ts`](../hooks/cities/api.ts) |
| `message_reactions` | [`hooks/chat/room/api.ts`](../hooks/chat/room/api.ts) |
| `messages` | [`hooks/chat/api.ts`](../hooks/chat/api.ts)<br>[`hooks/chat/room/api.ts`](../hooks/chat/room/api.ts) |
| `notifications` | [`hooks/notifications/api.ts`](../hooks/notifications/api.ts) |
| `payment_order_items` | [`hooks/usePaymentStores.ts`](../hooks/usePaymentStores.ts) |
| `payment_refund_requests` | [`hooks/useRefunds.ts`](../hooks/useRefunds.ts) |
| `payment_stores` | [`hooks/paymentStoreList.ts`](../hooks/paymentStoreList.ts)<br>[`hooks/useAccountDeletion.ts`](../hooks/useAccountDeletion.ts)<br>[`supabase/functions/squarespace-store/handler.ts`](../supabase/functions/squarespace-store/handler.ts) |
| `point_balances` | [`hooks/profile/api.ts`](../hooks/profile/api.ts) |
| `point_events` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) |
| `profiles` | [`hooks/accounts/api.ts`](../hooks/accounts/api.ts)<br>[`hooks/chat/room/api.ts`](../hooks/chat/room/api.ts)<br>[`hooks/event/api.ts`](../hooks/event/api.ts)<br>[`hooks/profile/api.ts`](../hooks/profile/api.ts)<br>[`hooks/tournament/api.ts`](../hooks/tournament/api.ts)<br>[`supabase/functions/generate-badge-art/index.ts`](../supabase/functions/generate-badge-art/index.ts)<br>+3 more files |
| `program_free_agents` | [`hooks/programs/teams/api.ts`](../hooks/programs/teams/api.ts) |
| `push_receipts` | [`supabase/functions/check-push-receipts/handler.ts`](../supabase/functions/check-push-receipts/handler.ts)<br>[`supabase/functions/send-chat-push/handler.ts`](../supabase/functions/send-chat-push/handler.ts)<br>[`supabase/functions/send-notification-push/handler.ts`](../supabase/functions/send-notification-push/handler.ts) |
| `push_tokens` | [`hooks/notifications/api.ts`](../hooks/notifications/api.ts)<br>[`supabase/functions/check-push-receipts/handler.ts`](../supabase/functions/check-push-receipts/handler.ts)<br>[`supabase/functions/send-chat-push/handler.ts`](../supabase/functions/send-chat-push/handler.ts)<br>[`supabase/functions/send-notification-push/handler.ts`](../supabase/functions/send-notification-push/handler.ts) |
| `rate_limits` | [`supabase/functions/login-with-username/handler.ts`](../supabase/functions/login-with-username/handler.ts) |
| `sponsored_events` | [`lib/startupConfig.ts`](../lib/startupConfig.ts) |
| `tags` | [`hooks/host/api.ts`](../hooks/host/api.ts) |
| `tournament_clubs` | [`hooks/tournament/useTournamentDraft.ts`](../hooks/tournament/useTournamentDraft.ts) |
| `tournament_comments` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts)<br>[`hooks/tournament/api.ts`](../hooks/tournament/api.ts) |
| `tournament_divisions` | [`hooks/tournament/api.ts`](../hooks/tournament/api.ts) |
| `tournament_matches` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts)<br>[`hooks/tournament/api.ts`](../hooks/tournament/api.ts) |
| `tournament_pools` | [`hooks/tournament/api.ts`](../hooks/tournament/api.ts) |
| `tournament_prizes` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts)<br>[`hooks/tournament/api.ts`](../hooks/tournament/api.ts) |
| `tournament_rules` | [`hooks/tournament/api.ts`](../hooks/tournament/api.ts) |
| `tournament_sets` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts) |
| `tournament_team_invitations` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts)<br>[`hooks/tournament/api.ts`](../hooks/tournament/api.ts) |
| `tournament_team_join_requests` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts)<br>[`hooks/tournament/api.ts`](../hooks/tournament/api.ts) |
| `tournament_team_members` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts)<br>[`hooks/tournament/api.ts`](../hooks/tournament/api.ts)<br>[`hooks/tournament/offline/api.ts`](../hooks/tournament/offline/api.ts) |
| `tournament_teams` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts)<br>[`hooks/tournament/api.ts`](../hooks/tournament/api.ts)<br>[`hooks/tournament/useMakeTeams.ts`](../hooks/tournament/useMakeTeams.ts) |
| `tournament_trophies` | [`hooks/tournament/api.ts`](../hooks/tournament/api.ts) |
| `tournaments` | [`hooks/feed/api.ts`](../hooks/feed/api.ts)<br>[`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts)<br>[`hooks/tournament/api.ts`](../hooks/tournament/api.ts)<br>[`hooks/tournament/offline/api.ts`](../hooks/tournament/offline/api.ts)<br>[`hooks/tournament/useMakeTeams.ts`](../hooks/tournament/useMakeTeams.ts)<br>[`hooks/useTournamentList.ts`](../hooks/useTournamentList.ts) |
| `user_badges` | [`hooks/profile/api.ts`](../hooks/profile/api.ts) |
| `user_event_templates` | [`hooks/host/api.ts`](../hooks/host/api.ts)<br>[`hooks/host/useHostContext.ts`](../hooks/host/useHostContext.ts) |
| `user_settings` | [`hooks/profile/api.ts`](../hooks/profile/api.ts)<br>[`hooks/settings/api.ts`](../hooks/settings/api.ts)<br>[`supabase/functions/send-chat-push/handler.ts`](../supabase/functions/send-chat-push/handler.ts)<br>[`supabase/functions/send-notification-push/handler.ts`](../supabase/functions/send-notification-push/handler.ts) |

</details>

### Database RPC calls

| RPC | Call sites | SQL definition |
|---|---|---|
| `accept_tournament_invite` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts) | [`supabase/migrations/20261025120000_tournament_rpcs.sql`](../supabase/migrations/20261025120000_tournament_rpcs.sql) |
| `add_player_plus_one` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) | [`supabase/migrations/20261205230000_player_plus_ones.sql`](../supabase/migrations/20261205230000_player_plus_ones.sql) |
| `admin_metrics_events` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261111150000_admin_metrics_events.sql`](../supabase/migrations/20261111150000_admin_metrics_events.sql)<br>[`supabase/migrations/20261124030000_metrics_skip_bot_sessions.down.sql`](../supabase/migrations/20261124030000_metrics_skip_bot_sessions.down.sql)<br>[`supabase/migrations/20261124030000_metrics_skip_bot_sessions.sql`](../supabase/migrations/20261124030000_metrics_skip_bot_sessions.sql)<br>[`supabase/migrations/20261206160000_metrics_real_people.down.sql`](../supabase/migrations/20261206160000_metrics_real_people.down.sql)<br>[`supabase/migrations/20261206160000_metrics_real_people.sql`](../supabase/migrations/20261206160000_metrics_real_people.sql) |
| `admin_metrics_overview` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261111120000_admin_metrics.sql`](../supabase/migrations/20261111120000_admin_metrics.sql)<br>[`supabase/migrations/20261112090000_metrics_excluded_users.down.sql`](../supabase/migrations/20261112090000_metrics_excluded_users.down.sql)<br>[`supabase/migrations/20261112090000_metrics_excluded_users.sql`](../supabase/migrations/20261112090000_metrics_excluded_users.sql)<br>[`supabase/migrations/20261124030000_metrics_skip_bot_sessions.down.sql`](../supabase/migrations/20261124030000_metrics_skip_bot_sessions.down.sql)<br>[`supabase/migrations/20261124030000_metrics_skip_bot_sessions.sql`](../supabase/migrations/20261124030000_metrics_skip_bot_sessions.sql)<br>[`supabase/migrations/20261206160000_metrics_real_people.down.sql`](../supabase/migrations/20261206160000_metrics_real_people.down.sql)<br>+1 more files |
| `admin_online_now` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261111120000_admin_metrics.sql`](../supabase/migrations/20261111120000_admin_metrics.sql)<br>[`supabase/migrations/20261206160000_metrics_real_people.down.sql`](../supabase/migrations/20261206160000_metrics_real_people.down.sql)<br>[`supabase/migrations/20261206160000_metrics_real_people.sql`](../supabase/migrations/20261206160000_metrics_real_people.sql) |
| `admin_refund_metrics` | [`hooks/useRefundMetrics.ts`](../hooks/useRefundMetrics.ts) | [`supabase/migrations/20261202220000_admin_refund_metrics.sql`](../supabase/migrations/20261202220000_admin_refund_metrics.sql) |
| `admin_reports` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261113010000_user_reports.sql`](../supabase/migrations/20261113010000_user_reports.sql) |
| `admin_resolve_report` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261113010000_user_reports.sql`](../supabase/migrations/20261113010000_user_reports.sql) |
| `admin_retention` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261111120000_admin_metrics.sql`](../supabase/migrations/20261111120000_admin_metrics.sql) |
| `admin_search_terms` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261206090000_search_terms.sql`](../supabase/migrations/20261206090000_search_terms.sql) |
| `admin_traffic_series` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261120030000_admin_traffic_series.sql`](../supabase/migrations/20261120030000_admin_traffic_series.sql)<br>[`supabase/migrations/20261206160000_metrics_real_people.down.sql`](../supabase/migrations/20261206160000_metrics_real_people.down.sql)<br>[`supabase/migrations/20261206160000_metrics_real_people.sql`](../supabase/migrations/20261206160000_metrics_real_people.sql) |
| `admin_user_activity` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261111120000_admin_metrics.sql`](../supabase/migrations/20261111120000_admin_metrics.sql) |
| `admin_users` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261111120000_admin_metrics.sql`](../supabase/migrations/20261111120000_admin_metrics.sql) |
| `app_heartbeat` | [`lib/analytics.ts`](../lib/analytics.ts) | [`supabase/migrations/20261110230000_usage_sessions.sql`](../supabase/migrations/20261110230000_usage_sessions.sql) |
| `award_my_badges` | [`hooks/profile/api.ts`](../hooks/profile/api.ts) | [`supabase/migrations/20261204170000_badges_on_server.sql`](../supabase/migrations/20261204170000_badges_on_server.sql) |
| `cancel_event` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) | [`supabase/migrations/20261221181000_cancel_event.sql`](../supabase/migrations/20261221181000_cancel_event.sql) |
| `cancel_friend_request` | [`hooks/friends/api.ts`](../hooks/friends/api.ts) | [`supabase/migrations/20261028203837_friends.sql`](../supabase/migrations/20261028203837_friends.sql) |
| `check_rate_limit` | [`supabase/functions/login-with-username/handler.ts`](../supabase/functions/login-with-username/handler.ts)<br>[`supabase/functions/squarespace-store/handler.ts`](../supabase/functions/squarespace-store/handler.ts)<br>[`supabase/functions/squarespace-sync/handler.ts`](../supabase/functions/squarespace-sync/handler.ts) | [`supabase/migrations/20261028120200_rate_limit_core.sql`](../supabase/migrations/20261028120200_rate_limit_core.sql) |
| `claim_bring_item` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) | [`supabase/migrations/20261112190000_event_bring_items.sql`](../supabase/migrations/20261112190000_event_bring_items.sql) |
| `complete_tournament` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts) | [`supabase/migrations/20261028205312_tournament_trophies.sql`](../supabase/migrations/20261028205312_tournament_trophies.sql)<br>[`supabase/migrations/20261212010000_division_trophies.down.sql`](../supabase/migrations/20261212010000_division_trophies.down.sql)<br>[`supabase/migrations/20261212010000_division_trophies.sql`](../supabase/migrations/20261212010000_division_trophies.sql) |
| `create_club_poll` | [`hooks/club/api.ts`](../hooks/club/api.ts) | [`supabase/migrations/20261113180000_club_polls.sql`](../supabase/migrations/20261113180000_club_polls.sql) |
| `credit_team_spot` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261206010000_team_spot_credit.sql`](../supabase/migrations/20261206010000_team_spot_credit.sql) |
| `current_user_is_admin` | [`hooks/useAdminMetrics.ts`](../hooks/useAdminMetrics.ts) | [`supabase/migrations/20261028170100_ads.sql`](../supabase/migrations/20261028170100_ads.sql) |
| `delete_account` | [`supabase/functions/delete-account/handler.ts`](../supabase/functions/delete-account/handler.ts) | [`supabase/migrations/20261028130000_account_deletion.sql`](../supabase/migrations/20261028130000_account_deletion.sql) |
| `dismiss_payment_item` | [`hooks/usePaymentStores.ts`](../hooks/usePaymentStores.ts) | [`supabase/migrations/20261201090000_squarespace_payments.sql`](../supabase/migrations/20261201090000_squarespace_payments.sql) |
| `find_or_create_dm` | [`hooks/chat/api.ts`](../hooks/chat/api.ts) | [`supabase/migrations/20261028140000_rate_limits.down.sql`](../supabase/migrations/20261028140000_rate_limits.down.sql)<br>[`supabase/migrations/20261028140000_rate_limits.sql`](../supabase/migrations/20261028140000_rate_limits.sql) |
| `get_account_deletion_preview` | [`hooks/useAccountDeletion.ts`](../hooks/useAccountDeletion.ts) | [`supabase/migrations/20261028130000_account_deletion.sql`](../supabase/migrations/20261028130000_account_deletion.sql) |
| `get_ad_free_status` | [`hooks/useAdFree.ts`](../hooks/useAdFree.ts) | [`supabase/migrations/20261028170200_ad_free_redeem.sql`](../supabase/migrations/20261028170200_ad_free_redeem.sql) |
| `get_email_by_username` | [`supabase/functions/login-with-username/handler.ts`](../supabase/functions/login-with-username/handler.ts) | Not checked in |
| `get_event_bring_list` | [`hooks/event/setup/api.ts`](../hooks/event/setup/api.ts) | [`supabase/migrations/20261112190000_event_bring_items.sql`](../supabase/migrations/20261112190000_event_bring_items.sql) |
| `get_event_card_attendee_previews` | [`hooks/feed/api.ts`](../hooks/feed/api.ts) | [`supabase/migrations/20260811030000_event_card_attendee_previews_rpc.sql`](../supabase/migrations/20260811030000_event_card_attendee_previews_rpc.sql) |
| `get_feed_span` | [`hooks/feed/api.ts`](../hooks/feed/api.ts) | [`supabase/migrations/20261025220000_get_feed_span.sql`](../supabase/migrations/20261025220000_get_feed_span.sql)<br>[`supabase/migrations/20261206060000_club_colors.down.sql`](../supabase/migrations/20261206060000_club_colors.down.sql)<br>[`supabase/migrations/20261206060000_club_colors.sql`](../supabase/migrations/20261206060000_club_colors.sql)<br>[`supabase/migrations/20261206200000_feed_span_event_coords.down.sql`](../supabase/migrations/20261206200000_feed_span_event_coords.down.sql)<br>[`supabase/migrations/20261206200000_feed_span_event_coords.sql`](../supabase/migrations/20261206200000_feed_span_event_coords.sql)<br>[`supabase/migrations/20261212040000_external_session_coordinates.down.sql`](../supabase/migrations/20261212040000_external_session_coordinates.down.sql)<br>+1 more files |
| `get_friends_going` | [`hooks/friends/api.ts`](../hooks/friends/api.ts) | [`supabase/migrations/20261028203837_friends.sql`](../supabase/migrations/20261028203837_friends.sql) |
| `get_my_conversations` | [`hooks/chat/api.ts`](../hooks/chat/api.ts) | Not checked in |
| `get_played_with` | [`hooks/friends/api.ts`](../hooks/friends/api.ts) | [`supabase/migrations/20261207020000_get_played_with.sql`](../supabase/migrations/20261207020000_get_played_with.sql) |
| `get_public_tournament` | [`hooks/tournament/api.ts`](../hooks/tournament/api.ts) | [`supabase/migrations/20261119030000_public_tournament.sql`](../supabase/migrations/20261119030000_public_tournament.sql) |
| `join_with_credit` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261202170000_payment_credit.sql`](../supabase/migrations/20261202170000_payment_credit.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.down.sql`](../supabase/migrations/20261202190000_payment_sync_guards.down.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.sql`](../supabase/migrations/20261202190000_payment_sync_guards.sql) |
| `join_with_team_pass` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261205220000_team_pass.sql`](../supabase/migrations/20261205220000_team_pass.sql) |
| `leave_paid_game` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261202170000_payment_credit.sql`](../supabase/migrations/20261202170000_payment_credit.sql)<br>[`supabase/migrations/20261205220000_team_pass.down.sql`](../supabase/migrations/20261205220000_team_pass.down.sql)<br>[`supabase/migrations/20261205220000_team_pass.sql`](../supabase/migrations/20261205220000_team_pass.sql) |
| `link_poll_event` | [`hooks/club/api.ts`](../hooks/club/api.ts) | [`supabase/migrations/20261113180000_club_polls.sql`](../supabase/migrations/20261113180000_club_polls.sql)<br>[`supabase/migrations/20261211120000_poll_game_notify.sql`](../supabase/migrations/20261211120000_poll_game_notify.sql) |
| `mark_all_conversations_read` | [`hooks/chat/api.ts`](../hooks/chat/api.ts) | [`supabase/migrations/20261208090000_mark_all_conversations_read.sql`](../supabase/migrations/20261208090000_mark_all_conversations_read.sql) |
| `mark_all_notifications_read` | [`hooks/notifications/api.ts`](../hooks/notifications/api.ts) | [`supabase/migrations/20260402120000_notifications_inbox.sql`](../supabase/migrations/20260402120000_notifications_inbox.sql) |
| `mark_conversation_read` | [`hooks/chat/api.ts`](../hooks/chat/api.ts) | Not checked in |
| `mark_notification_read` | [`hooks/notifications/api.ts`](../hooks/notifications/api.ts) | [`supabase/migrations/20260402120000_notifications_inbox.sql`](../supabase/migrations/20260402120000_notifications_inbox.sql) |
| `my_credit_expiry_for_event` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261206030000_credit_expiry.sql`](../supabase/migrations/20261206030000_credit_expiry.sql) |
| `my_credit_for_event` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261202170000_payment_credit.sql`](../supabase/migrations/20261202170000_payment_credit.sql) |
| `my_payment_credits` | [`hooks/useMyCredits.ts`](../hooks/useMyCredits.ts) | [`supabase/migrations/20261202170000_payment_credit.sql`](../supabase/migrations/20261202170000_payment_credit.sql)<br>[`supabase/migrations/20261206030000_credit_expiry.down.sql`](../supabase/migrations/20261206030000_credit_expiry.down.sql) |
| `note_search_term` | [`lib/searchTerms.ts`](../lib/searchTerms.ts) | [`supabase/migrations/20261206090000_search_terms.sql`](../supabase/migrations/20261206090000_search_terms.sql) |
| `payment_cron_secret` | [`supabase/functions/squarespace-sync/handler.ts`](../supabase/functions/squarespace-sync/handler.ts) | [`supabase/migrations/20261201090000_squarespace_payments.sql`](../supabase/migrations/20261201090000_squarespace_payments.sql) |
| `payment_store_key` | [`supabase/functions/squarespace-store/handler.ts`](../supabase/functions/squarespace-store/handler.ts)<br>[`supabase/functions/squarespace-sync/handler.ts`](../supabase/functions/squarespace-sync/handler.ts) | [`supabase/migrations/20261201090000_squarespace_payments.sql`](../supabase/migrations/20261201090000_squarespace_payments.sql) |
| `payment_sync_work` | [`supabase/functions/squarespace-sync/handler.ts`](../supabase/functions/squarespace-sync/handler.ts) | [`supabase/migrations/20261201090000_squarespace_payments.sql`](../supabase/migrations/20261201090000_squarespace_payments.sql)<br>[`supabase/migrations/20261202210000_payment_refund_sync.down.sql`](../supabase/migrations/20261202210000_payment_refund_sync.down.sql)<br>[`supabase/migrations/20261202210000_payment_refund_sync.sql`](../supabase/migrations/20261202210000_payment_refund_sync.sql)<br>[`supabase/migrations/20261205220000_team_pass.down.sql`](../supabase/migrations/20261205220000_team_pass.down.sql)<br>[`supabase/migrations/20261205220000_team_pass.sql`](../supabase/migrations/20261205220000_team_pass.sql) |
| `post_solo_teams` | [`hooks/tournament/useMakeTeams.ts`](../hooks/tournament/useMakeTeams.ts) | [`supabase/migrations/20261124230000_tournament_solo_teams.sql`](../supabase/migrations/20261124230000_tournament_solo_teams.sql) |
| `program_free_agent_counts` | [`hooks/programs/teams/api.ts`](../hooks/programs/teams/api.ts) | [`supabase/migrations/20261115120000_program_free_agents.sql`](../supabase/migrations/20261115120000_program_free_agents.sql) |
| `push_webhook_secret` | [`supabase/functions/check-push-receipts/handler.ts`](../supabase/functions/check-push-receipts/handler.ts)<br>[`supabase/functions/send-chat-push/handler.ts`](../supabase/functions/send-chat-push/handler.ts)<br>[`supabase/functions/send-notification-push/handler.ts`](../supabase/functions/send-notification-push/handler.ts) | [`supabase/migrations/20261206030000_push_webhooks.sql`](../supabase/migrations/20261206030000_push_webhooks.sql) |
| `record_payment_matches` | [`supabase/functions/squarespace-sync/handler.ts`](../supabase/functions/squarespace-sync/handler.ts) | [`supabase/migrations/20261201090000_squarespace_payments.sql`](../supabase/migrations/20261201090000_squarespace_payments.sql)<br>[`supabase/migrations/20261202170000_payment_credit.down.sql`](../supabase/migrations/20261202170000_payment_credit.down.sql)<br>[`supabase/migrations/20261202170000_payment_credit.sql`](../supabase/migrations/20261202170000_payment_credit.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.down.sql`](../supabase/migrations/20261202190000_payment_sync_guards.down.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.sql`](../supabase/migrations/20261202190000_payment_sync_guards.sql)<br>[`supabase/migrations/20261202210000_payment_refund_sync.down.sql`](../supabase/migrations/20261202210000_payment_refund_sync.down.sql)<br>+3 more files |
| `record_payment_refunds` | [`supabase/functions/squarespace-sync/handler.ts`](../supabase/functions/squarespace-sync/handler.ts) | [`supabase/migrations/20261202210000_payment_refund_sync.sql`](../supabase/migrations/20261202210000_payment_refund_sync.sql)<br>[`supabase/migrations/20261222120000_credit_checks.down.sql`](../supabase/migrations/20261222120000_credit_checks.down.sql)<br>[`supabase/migrations/20261222120000_credit_checks.sql`](../supabase/migrations/20261222120000_credit_checks.sql) |
| `redeem_ad_free` | [`hooks/useAdFree.ts`](../hooks/useAdFree.ts) | [`supabase/migrations/20261028170200_ad_free_redeem.sql`](../supabase/migrations/20261028170200_ad_free_redeem.sql) |
| `release_bring_item` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) | [`supabase/migrations/20261112190000_event_bring_items.sql`](../supabase/migrations/20261112190000_event_bring_items.sql) |
| `remove_added_player` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261205230000_player_plus_ones.sql`](../supabase/migrations/20261205230000_player_plus_ones.sql) |
| `remove_friend` | [`hooks/friends/api.ts`](../hooks/friends/api.ts) | [`supabase/migrations/20261028203837_friends.sql`](../supabase/migrations/20261028203837_friends.sql) |
| `remove_payment_store` | [`hooks/usePaymentStores.ts`](../hooks/usePaymentStores.ts) | [`supabase/migrations/20261201090000_squarespace_payments.sql`](../supabase/migrations/20261201090000_squarespace_payments.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.down.sql`](../supabase/migrations/20261202190000_payment_sync_guards.down.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.sql`](../supabase/migrations/20261202190000_payment_sync_guards.sql) |
| `replace_tournament_schedule` | [`hooks/tournament/actions/api.ts`](../hooks/tournament/actions/api.ts) | [`supabase/migrations/20261025120000_tournament_rpcs.sql`](../supabase/migrations/20261025120000_tournament_rpcs.sql) |
| `report_user` | [`hooks/profile/api.ts`](../hooks/profile/api.ts) | [`supabase/migrations/20261113010000_user_reports.sql`](../supabase/migrations/20261113010000_user_reports.sql)<br>[`supabase/migrations/20261206060000_club_colors.down.sql`](../supabase/migrations/20261206060000_club_colors.down.sql)<br>[`supabase/migrations/20261206060000_club_colors.sql`](../supabase/migrations/20261206060000_club_colors.sql) |
| `resolve_refund_request` | [`hooks/useRefunds.ts`](../hooks/useRefunds.ts) | [`supabase/migrations/20261202170000_payment_credit.sql`](../supabase/migrations/20261202170000_payment_credit.sql)<br>[`supabase/migrations/20261222120000_credit_checks.down.sql`](../supabase/migrations/20261222120000_credit_checks.down.sql)<br>[`supabase/migrations/20261222120000_credit_checks.sql`](../supabase/migrations/20261222120000_credit_checks.sql) |
| `respond_friend_request` | [`hooks/friends/api.ts`](../hooks/friends/api.ts) | [`supabase/migrations/20261028203837_friends.sql`](../supabase/migrations/20261028203837_friends.sql) |
| `save_court_queue` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) | [`supabase/migrations/20261120090000_event_court_queues.sql`](../supabase/migrations/20261120090000_event_court_queues.sql) |
| `save_event` | [`hooks/host/useSaveEvent.ts`](../hooks/host/useSaveEvent.ts) | [`supabase/migrations/20261113200000_save_event.sql`](../supabase/migrations/20261113200000_save_event.sql) |
| `save_event_bring_items` | [`hooks/host/useHostBringList.ts`](../hooks/host/useHostBringList.ts) | [`supabase/migrations/20261112190000_event_bring_items.sql`](../supabase/migrations/20261112190000_event_bring_items.sql) |
| `save_payment_store` | [`supabase/functions/squarespace-store/handler.ts`](../supabase/functions/squarespace-store/handler.ts) | [`supabase/migrations/20261201090000_squarespace_payments.sql`](../supabase/migrations/20261201090000_squarespace_payments.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.down.sql`](../supabase/migrations/20261202190000_payment_sync_guards.down.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.sql`](../supabase/migrations/20261202190000_payment_sync_guards.sql) |
| `save_tournament` | [`hooks/tournament/useSaveTournament.ts`](../hooks/tournament/useSaveTournament.ts) | [`supabase/migrations/20261118200000_save_tournament.sql`](../supabase/migrations/20261118200000_save_tournament.sql)<br>[`supabase/migrations/20261124230000_tournament_solo_teams.down.sql`](../supabase/migrations/20261124230000_tournament_solo_teams.down.sql)<br>[`supabase/migrations/20261124230000_tournament_solo_teams.sql`](../supabase/migrations/20261124230000_tournament_solo_teams.sql)<br>[`supabase/migrations/20261126020000_tournament_phase_rules.down.sql`](../supabase/migrations/20261126020000_tournament_phase_rules.down.sql)<br>[`supabase/migrations/20261126020000_tournament_phase_rules.sql`](../supabase/migrations/20261126020000_tournament_phase_rules.sql)<br>[`supabase/migrations/20261126040000_tournament_hosting.down.sql`](../supabase/migrations/20261126040000_tournament_hosting.down.sql)<br>+1 more files |
| `search_feed` | [`hooks/search/api.ts`](../hooks/search/api.ts) | [`supabase/migrations/20261113150000_search_feed.sql`](../supabase/migrations/20261113150000_search_feed.sql) |
| `search_members` | [`lib/memberSearch.ts`](../lib/memberSearch.ts) | [`supabase/migrations/20261028140000_rate_limits.sql`](../supabase/migrations/20261028140000_rate_limits.sql) |
| `send_friend_request` | [`hooks/friends/api.ts`](../hooks/friends/api.ts) | [`supabase/migrations/20261028203837_friends.sql`](../supabase/migrations/20261028203837_friends.sql) |
| `set_best_friend` | [`hooks/friends/api.ts`](../hooks/friends/api.ts) | [`supabase/migrations/20261028203837_friends.sql`](../supabase/migrations/20261028203837_friends.sql) |
| `set_club_game_alerts` | [`hooks/club/api.ts`](../hooks/club/api.ts) | [`supabase/migrations/20261113120000_new_game_alerts.sql`](../supabase/migrations/20261113120000_new_game_alerts.sql) |
| `set_event_payment_link` | [`hooks/host/useStoreProducts.ts`](../hooks/host/useStoreProducts.ts) | [`supabase/migrations/20261201090000_squarespace_payments.sql`](../supabase/migrations/20261201090000_squarespace_payments.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.down.sql`](../supabase/migrations/20261202190000_payment_sync_guards.down.sql)<br>[`supabase/migrations/20261202190000_payment_sync_guards.sql`](../supabase/migrations/20261202190000_payment_sync_guards.sql) |
| `set_event_team_pass` | [`hooks/host/useStoreProducts.ts`](../hooks/host/useStoreProducts.ts) | [`supabase/migrations/20261205220000_team_pass.sql`](../supabase/migrations/20261205220000_team_pass.sql) |
| `set_no_show` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) | [`supabase/migrations/20261104190000_event_no_show.sql`](../supabase/migrations/20261104190000_event_no_show.sql) |
| `set_payment_alt_email` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261201090000_squarespace_payments.sql`](../supabase/migrations/20261201090000_squarespace_payments.sql) |
| `set_payment_store_refunds` | [`supabase/functions/squarespace-store/handler.ts`](../supabase/functions/squarespace-store/handler.ts) | [`supabase/migrations/20261202210000_payment_refund_sync.sql`](../supabase/migrations/20261202210000_payment_refund_sync.sql) |
| `set_running_late` | [`hooks/event/actions/api.ts`](../hooks/event/actions/api.ts) | [`supabase/migrations/20261227200000_running_late.sql`](../supabase/migrations/20261227200000_running_late.sql) |
| `set_team_spot_name` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261205220000_team_pass.sql`](../supabase/migrations/20261205220000_team_pass.sql) |
| `set_team_spot_player` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) | [`supabase/migrations/20261205230000_player_plus_ones.sql`](../supabase/migrations/20261205230000_player_plus_ones.sql) |
| `store_open_credits` | [`hooks/useAccountDeletion.ts`](../hooks/useAccountDeletion.ts)<br>[`hooks/useRefunds.ts`](../hooks/useRefunds.ts) | [`supabase/migrations/20261206030000_credit_expiry.sql`](../supabase/migrations/20261206030000_credit_expiry.sql) |
| `update_tournament` | [`hooks/tournament/useSaveTournament.ts`](../hooks/tournament/useSaveTournament.ts) | [`supabase/migrations/20261126040000_tournament_hosting.sql`](../supabase/migrations/20261126040000_tournament_hosting.sql) |
| `vote_club_poll` | [`hooks/club/api.ts`](../hooks/club/api.ts) | [`supabase/migrations/20261113180000_club_polls.sql`](../supabase/migrations/20261113180000_club_polls.sql) |

### Other Supabase surfaces

<details>
<summary>Auth, Realtime, Storage, and Edge Function call sites</summary>

| Surface | Name | Call sites |
|---|---|---|
| Auth | `exchangeCodeForSession` | [`lib/socialAuth.ts`](../lib/socialAuth.ts) |
| Auth | `getSession` | [`contexts/session.tsx`](../contexts/session.tsx)<br>[`hooks/accounts/api.ts`](../hooks/accounts/api.ts)<br>[`lib/sessionUser.ts`](../lib/sessionUser.ts) |
| Auth | `getUser` | [`contexts/session.tsx`](../contexts/session.tsx)<br>[`lib/sessionUser.ts`](../lib/sessionUser.ts) |
| Auth | `onAuthStateChange` | [`contexts/session.tsx`](../contexts/session.tsx)<br>[`hooks/accounts/api.ts`](../hooks/accounts/api.ts) |
| Auth | `resetPasswordForEmail` | [`lib/passwordReset.ts`](../lib/passwordReset.ts) |
| Auth | `setSession` | [`lib/socialAuth.ts`](../lib/socialAuth.ts)<br>[`lib/usernameAuth.ts`](../lib/usernameAuth.ts)<br>[`supabase/functions/login-with-username/handler.ts`](../supabase/functions/login-with-username/handler.ts) |
| Auth | `signInWithIdToken` | [`lib/socialAuth.ts`](../lib/socialAuth.ts) |
| Auth | `signInWithOAuth` | [`lib/socialAuth.ts`](../lib/socialAuth.ts) |
| Auth | `signInWithOtp` | [`lib/socialAuth.ts`](../lib/socialAuth.ts) |
| Auth | `signInWithPassword` | [`hooks/accounts/api.ts`](../hooks/accounts/api.ts)<br>[`hooks/useAccountDeletion.ts`](../hooks/useAccountDeletion.ts) |
| Auth | `signOut` | [`hooks/accounts/api.ts`](../hooks/accounts/api.ts)<br>[`hooks/useAccountDeletion.ts`](../hooks/useAccountDeletion.ts)<br>[`hooks/useSignOut.ts`](../hooks/useSignOut.ts) |
| Auth | `signUp` | [`hooks/accounts/api.ts`](../hooks/accounts/api.ts) |
| Auth | `startAutoRefresh` | [`lib/supabase.ts`](../lib/supabase.ts) |
| Auth | `stopAutoRefresh` | [`lib/supabase.ts`](../lib/supabase.ts) |
| Auth | `updateUser` | [`hooks/accounts/api.ts`](../hooks/accounts/api.ts) |
| Auth | `verifyOtp` | [`lib/socialAuth.ts`](../lib/socialAuth.ts) |
| Realtime table | `chat_silences` | [`utils/chatUtils.ts`](../utils/chatUtils.ts) |
| Realtime table | `conversation_members` | [`utils/chatUtils.ts`](../utils/chatUtils.ts) |
| Realtime table | `event_court_queues` | [`hooks/event/useCourtQueue.ts`](../hooks/event/useCourtQueue.ts) |
| Realtime table | `message_reactions` | [`utils/chatUtils.ts`](../utils/chatUtils.ts) |
| Realtime table | `messages` | [`utils/chatUtils.ts`](../utils/chatUtils.ts) |
| Storage bucket | `badges` | [`supabase/functions/generate-badge-art/index.ts`](../supabase/functions/generate-badge-art/index.ts) |
| Storage bucket | `chat-images` | [`hooks/chat/room/api.ts`](../hooks/chat/room/api.ts) |
| Edge Function | `places-proxy` | [`hooks/places/api.ts`](../hooks/places/api.ts) |
| Edge Function | `send-feedback-email` | [`lib/feedback.ts`](../lib/feedback.ts) |
| Edge Function | `squarespace-sync` | [`hooks/event/pay/api.ts`](../hooks/event/pay/api.ts) |

</details>

### Shared model index

| Section in `types/index.ts` | Exported types |
|---|---|
| Database Row Types | [`AppDatabase`](../types/index.ts), [`RpcReturns`](../types/index.ts), [`RpcArgs`](../types/index.ts), [`VolleyballPosition`](../types/index.ts), [`VolleyballSkillLevel`](../types/index.ts), [`ProfileBorder`](../types/index.ts), [`Profile`](../types/index.ts), [`NotificationType`](../types/index.ts), [`NotificationPrefType`](../types/index.ts), [`NotificationPrefs`](../types/index.ts), [`PushOnlyPrefKey`](../types/index.ts), [`NotificationGroupId`](../types/index.ts), [`NotificationGroup`](../types/index.ts), [`NotificationData`](../types/index.ts), [`NotificationItem`](../types/index.ts), [`NotificationRowProps`](../types/index.ts), [`InboxBucket`](../types/index.ts), [`InboxSection`](../types/index.ts), [`PushData`](../types/index.ts), [`WebPushState`](../types/index.ts), [`WebPushEnv`](../types/index.ts), [`Notification`](../types/index.ts), [`Event`](../types/index.ts) |
| Share links and previews (#130) | [`EventPreviewRow`](../types/index.ts), [`EventPreviewState`](../types/index.ts), [`EventPreviewMeta`](../types/index.ts), [`Surface`](../types/index.ts), [`CheerType`](../types/index.ts), [`Cheer`](../types/index.ts), [`EventAttendee`](../types/index.ts), [`NoShowColumns`](../types/index.ts), [`LateMinutes`](../types/index.ts), [`RunningLateModel`](../types/index.ts), [`RunningLateCardProps`](../types/index.ts), [`CancelEventArgs`](../types/index.ts), [`CancelEventResult`](../types/index.ts), [`GameRemoval`](../types/index.ts), [`SetNoShowArgs`](../types/index.ts), [`NoShowWindow`](../types/index.ts), [`EventAttendeeWithProfile`](../types/index.ts), [`EventAttendeeCountEmbed`](../types/index.ts), [`EventComment`](../types/index.ts), [`MentionUser`](../types/index.ts), [`MentionProfile`](../types/index.ts), [`EventCommentWithAuthor`](../types/index.ts), [`EventEditSource`](../types/index.ts), [`CommentPage`](../types/index.ts), [`EventCommentsPage`](../types/index.ts), [`EventGuest`](../types/index.ts), [`EventGuestPublicRow`](../types/index.ts), [`EventCohost`](../types/index.ts), [`EventCohostWithProfile`](../types/index.ts), [`FeedbackSubmission`](../types/index.ts), [`FeedbackKind`](../types/index.ts), [`FeedbackPriority`](../types/index.ts) |
| Query Response Types | [`EventWithDetails`](../types/index.ts), [`FeedSnapshot`](../types/index.ts), [`OfflineGame`](../types/index.ts), [`OfflineGames`](../types/index.ts), [`OfflineTournament`](../types/index.ts), [`OfflineTournaments`](../types/index.ts), [`QuerySnapshot`](../types/index.ts), [`SessionConfirmation`](../types/index.ts), [`ExternalSession`](../types/index.ts), [`PlaceSessionRow`](../types/index.ts), [`SearchScope`](../types/index.ts), [`SearchHost`](../types/index.ts), [`SearchClub`](../types/index.ts), [`SearchFeedResult`](../types/index.ts), [`SearchPerson`](../types/index.ts), [`SearchRowProps`](../types/index.ts), [`SearchSectionProps`](../types/index.ts), [`SearchResults`](../types/index.ts), [`ProgramDivision`](../types/index.ts), [`ExternalProgram`](../types/index.ts), [`ExternalProgramCardProps`](../types/index.ts), [`SheetTeamsViewProps`](../types/index.ts), [`SheetScoringPanelProps`](../types/index.ts), [`LiveScoresLinkProps`](../types/index.ts), [`ProgramHostChipsProps`](../types/index.ts), [`ProgramSectionProps`](../types/index.ts), [`ProgramsForRegion`](../types/index.ts) |
| Form Types | [`HostRecurrence`](../types/index.ts), [`PlaceCoordinates`](../types/index.ts), [`HostFormField`](../types/index.ts), [`HostFormProblem`](../types/index.ts), [`HostFormCheck`](../types/index.ts), [`HostFormParams`](../types/index.ts), [`CreateEventForm`](../types/index.ts), [`Tag`](../types/index.ts), [`UserEventTemplate`](../types/index.ts) |
| Club Types | [`MembershipType`](../types/index.ts), [`MajorCity`](../types/index.ts), [`GameAlertSurface`](../types/index.ts), [`GameAlertTime`](../types/index.ts), [`GameAlertPrefs`](../types/index.ts), [`GameAlertFilterKey`](../types/index.ts), [`UserSettings`](../types/index.ts), [`SettingsPatch`](../types/index.ts), [`SettingsChange`](../types/index.ts), [`FeedHostKey`](../types/index.ts), [`FeedHostChoice`](../types/index.ts), [`FeedViewFilters`](../types/index.ts), [`SavedFeedFilter`](../types/index.ts), [`FeedHostRowProps`](../types/index.ts), [`SavedFiltersRowProps`](../types/index.ts), [`SavedFilterSheetProps`](../types/index.ts), [`HiddenFeedKind`](../types/index.ts), [`HiddenFeedEntry`](../types/index.ts), [`HideFeedOption`](../types/index.ts), [`FeedItemShellProps`](../types/index.ts), [`HiddenCountRowProps`](../types/index.ts), [`HideFeedSheetProps`](../types/index.ts), [`HiddenFeedControls`](../types/index.ts), [`UsernameLoginSession`](../types/index.ts), [`ReminderLeadMinutes`](../types/index.ts), [`NotificationSettingRowProps`](../types/index.ts), [`ReminderCopy`](../types/index.ts), [`BannerDef`](../types/index.ts), [`BannerAction`](../types/index.ts) |
| Ads (constants/ads.ts, hooks/useFeedAds.ts, utils/feedAds.ts) | [`AdBanner`](../types/index.ts), [`FeedAds`](../types/index.ts), [`FeedAdPlacement`](../types/index.ts), [`AdFreeStatus`](../types/index.ts), [`AdFreeRedeemResult`](../types/index.ts) |
| Tours (constants/tours.ts, contexts/tour.tsx) | [`TourId`](../types/index.ts), [`TourPlacement`](../types/index.ts), [`TourStepDef`](../types/index.ts), [`TourDef`](../types/index.ts), [`TourSource`](../types/index.ts), [`TourShell`](../types/index.ts), [`TourControls`](../types/index.ts), [`TourRect`](../types/index.ts), [`TourSize`](../types/index.ts), [`TourInsets`](../types/index.ts), [`TourCardPosition`](../types/index.ts), [`TourMeasurable`](../types/index.ts), [`Club`](../types/index.ts), [`ClubMember`](../types/index.ts), [`ClubWithDetails`](../types/index.ts), [`ClubPost`](../types/index.ts), [`ClubPostLike`](../types/index.ts), [`ClubPostComment`](../types/index.ts), [`ClubPostCommentWithAuthor`](../types/index.ts), [`ClubPostWithFeed`](../types/index.ts), [`ClubPollKind`](../types/index.ts), [`ClubPollOption`](../types/index.ts), [`ClubPoll`](../types/index.ts), [`ClubPollOptionTally`](../types/index.ts), [`ClubPollTally`](../types/index.ts), [`ClubPollDraftOption`](../types/index.ts), [`PollBlockProps`](../types/index.ts), [`PollComposerProps`](../types/index.ts) |
| Derived / Computed Types | [`AttendanceStatus`](../types/index.ts), [`TeamAssignment`](../types/index.ts), [`MyEventStatus`](../types/index.ts), [`MyUpcomingEvent`](../types/index.ts) |
| Events Feed Types | [`FeedFilter`](../types/index.ts), [`FeedFilterChip`](../types/index.ts), [`FeedDaySection`](../types/index.ts), [`FillFeedInput`](../types/index.ts), [`FeedCardContext`](../types/index.ts), [`EventsFeedDesktopProps`](../types/index.ts), [`EventsFeedMobileProps`](../types/index.ts), [`FeedHeaderHandle`](../types/index.ts), [`CollapsingFeedProps`](../types/index.ts), [`FeedHiding`](../types/index.ts), [`FeedSectionOptions`](../types/index.ts), [`SurfaceFilter`](../types/index.ts), [`SurfaceFilterProps`](../types/index.ts), [`FeedRsvpAction`](../types/index.ts), [`FeedRsvpVars`](../types/index.ts), [`FeedRsvpResult`](../types/index.ts), [`EventsHeaderProps`](../types/index.ts), [`FilterChipsProps`](../types/index.ts), [`FeedEmptyProps`](../types/index.ts), [`NextUpCardProps`](../types/index.ts) |
| Chat Types | [`ConversationType`](../types/index.ts), [`Message`](../types/index.ts), [`MessageReaction`](../types/index.ts), [`ConversationRow`](../types/index.ts), [`ChatSilence`](../types/index.ts), [`ChatSilenceWithProfile`](../types/index.ts), [`WaitlistRow`](../types/index.ts), [`FeedSpanAnswer`](../types/index.ts), [`ChatSilenceRow`](../types/index.ts), [`ProfileBrief`](../types/index.ts), [`MessageWithDetails`](../types/index.ts), [`ChatMessageListProps`](../types/index.ts) |
| Friends (#15) | [`Friend`](../types/index.ts), [`FriendRequest`](../types/index.ts), [`FriendsData`](../types/index.ts), [`FriendRequestRow`](../types/index.ts), [`FriendAction`](../types/index.ts), [`FriendStatus`](../types/index.ts), [`FriendButtonOptions`](../types/index.ts), [`FriendButtonModel`](../types/index.ts), [`FriendButtonHook`](../types/index.ts), [`FriendRowActionsProps`](../types/index.ts), [`FriendButtonProps`](../types/index.ts), [`PlayedWithRow`](../types/index.ts), [`PlayedWithCardProps`](../types/index.ts), [`FriendManageSheetProps`](../types/index.ts), [`UsualSession`](../types/index.ts), [`PlaceGames`](../types/index.ts), [`Place`](../types/index.ts), [`PlaceHeaderProps`](../types/index.ts), [`OutsideSessionSheetProps`](../types/index.ts), [`FriendRowProps`](../types/index.ts), [`FriendsGoingLineProps`](../types/index.ts), [`FriendGoing`](../types/index.ts) |
| Badge Types | [`CardBgType`](../types/index.ts), [`BadgeType`](../types/index.ts), [`UserBadge`](../types/index.ts), [`BadgeArt`](../types/index.ts), [`BadgeArtMap`](../types/index.ts) |
| Tournament Types | [`TournamentStatus`](../types/index.ts), [`TournamentFormat`](../types/index.ts), [`TournamentBracketType`](../types/index.ts), [`TournamentStage`](../types/index.ts), [`TournamentTeamStatus`](../types/index.ts), [`TournamentMatchStatus`](../types/index.ts), [`Tournament`](../types/index.ts), [`TournamentTeamMode`](../types/index.ts), [`MakeTeamsData`](../types/index.ts), [`SoloTeamDraft`](../types/index.ts), [`TournamentRules`](../types/index.ts), [`TournamentTeam`](../types/index.ts), [`TournamentTeamMember`](../types/index.ts), [`TournamentPool`](../types/index.ts), [`TournamentMatch`](../types/index.ts), [`TournamentSet`](../types/index.ts), [`TournamentDraft`](../types/index.ts), [`TournamentPhase`](../types/index.ts), [`PhaseScoring`](../types/index.ts), [`TournamentPhaseRules`](../types/index.ts), [`TournamentSaveStatus`](../types/index.ts), [`TournamentWizardProps`](../types/index.ts), [`UpdateTournamentInput`](../types/index.ts), [`SaveTournamentInput`](../types/index.ts), [`TournamentFormatOption`](../types/index.ts), [`TournamentClubOption`](../types/index.ts), [`TournamentPlayerOption`](../types/index.ts), [`TournamentEditState`](../types/index.ts), [`WizardFieldProps`](../types/index.ts), [`WizardTextBoxProps`](../types/index.ts), [`WizardStepperProps`](../types/index.ts), [`WizardStepperRowProps`](../types/index.ts), [`WizardToggleProps`](../types/index.ts), [`WizardChoiceProps`](../types/index.ts), [`WizardPickRowProps`](../types/index.ts), [`TournamentFeeFieldProps`](../types/index.ts), [`TournamentStepProps`](../types/index.ts), [`TournamentFormField`](../types/index.ts), [`TournamentFormProblem`](../types/index.ts), [`TournamentFormErrors`](../types/index.ts), [`TournamentFormCheck`](../types/index.ts), [`FieldScroll`](../types/index.ts), [`TournamentBasicsStepProps`](../types/index.ts), [`TournamentPlaysStepProps`](../types/index.ts), [`TournamentPlanLineProps`](../types/index.ts), [`TournamentSaveButtonsProps`](../types/index.ts) |
| Tournament Discussion | [`TournamentComment`](../types/index.ts), [`TournamentCommentWithAuthor`](../types/index.ts), [`TournamentCommentsPage`](../types/index.ts) |
| Tournament Team Management | [`TournamentTeamInvitationStatus`](../types/index.ts), [`TournamentTeamInvitation`](../types/index.ts), [`TournamentJoinRequestStatus`](../types/index.ts), [`TournamentTeamJoinRequest`](../types/index.ts) |
| Tournament Prizes | [`TournamentPrize`](../types/index.ts) |
| Tournament Team with roster | [`TournamentTeamWithRoster`](../types/index.ts) |
| Google Places prediction | [`GooglePlacePrediction`](../types/index.ts), [`AppConfigRow`](../types/index.ts), [`UpdateRequirement`](../types/index.ts) |
| Session | [`SessionState`](../types/index.ts) |
| UI primitives (components/ui) | [`IoniconName`](../types/index.ts), [`SpinnerProps`](../types/index.ts), [`ScreenStateProps`](../types/index.ts), [`FormFieldProps`](../types/index.ts), [`FormHeaderProps`](../types/index.ts), [`DayHeaderProps`](../types/index.ts), [`EmptyStateProps`](../types/index.ts), [`ChipVariant`](../types/index.ts), [`ChipProps`](../types/index.ts), [`NeedsConnectionNoteProps`](../types/index.ts), [`IconButtonProps`](../types/index.ts), [`ScreenHeaderProps`](../types/index.ts), [`BackButtonProps`](../types/index.ts), [`ConfirmDialogProps`](../types/index.ts), [`ConfirmRequest`](../types/index.ts), [`TabBarHideOptions`](../types/index.ts), [`TabBarProps`](../types/index.ts), [`TabsProvidersProps`](../types/index.ts), [`TopBarProps`](../types/index.ts), [`ClubBrief`](../types/index.ts), [`SheetDrag`](../types/index.ts), [`SheetGrabProps`](../types/index.ts), [`BottomSheetProps`](../types/index.ts), [`PhonePushCardProps`](../types/index.ts), [`KeyboardSpaceProps`](../types/index.ts), [`FormScrollInput`](../types/index.ts), [`ScreenContainerProps`](../types/index.ts) |
| Profile / club / host (Phase B4) | [`ProfilePatch`](../types/index.ts), [`ToastState`](../types/index.ts), [`ClubListItem`](../types/index.ts), [`ClubDetailData`](../types/index.ts), [`ClubPostsData`](../types/index.ts), [`OwnedClubOption`](../types/index.ts) |
| Schedule generator | [`ScheduleConfig`](../types/index.ts), [`ScheduleInput`](../types/index.ts), [`SchedulePool`](../types/index.ts), [`ScheduleMatch`](../types/index.ts), [`TimedBracketMatch`](../types/index.ts), [`GeneratedSchedule`](../types/index.ts) |
| Screen data | [`TournamentCore`](../types/index.ts), [`TournamentViewer`](../types/index.ts), [`JoinRequestRequester`](../types/index.ts), [`TournamentJoinRequestWithRequester`](../types/index.ts), [`PendingInvite`](../types/index.ts), [`MyRegistration`](../types/index.ts), [`TournamentMatchRow`](../types/index.ts), [`MyTournamentGame`](../types/index.ts), [`MyTournamentResult`](../types/index.ts), [`TournamentConfirm`](../types/index.ts), [`TournamentInviteCandidate`](../types/index.ts) |
| Event detail hooks (hooks/event) | [`TeamSource`](../types/index.ts), [`BalancePlayer`](../types/index.ts), [`TeamSummary`](../types/index.ts), [`TeamMode`](../types/index.ts), [`RandomizeResult`](../types/index.ts), [`PendingCheer`](../types/index.ts), [`EventCommentPostVars`](../types/index.ts), [`RemoveDialogState`](../types/index.ts), [`RemoveDialogAction`](../types/index.ts), [`ZoneLayout`](../types/index.ts), [`LazyChunkBoundaryProps`](../types/index.ts), [`LazyChunkBoundaryState`](../types/index.ts), [`LegendBorderProps`](../types/index.ts), [`EventData`](../types/index.ts), [`EventAttendanceApi`](../types/index.ts), [`EventCommentsApi`](../types/index.ts), [`EventPaymentsApi`](../types/index.ts), [`EventCheersApi`](../types/index.ts), [`CohostsApi`](../types/index.ts), [`EventTeamsApi`](../types/index.ts), [`TeamDragApi`](../types/index.ts), [`TournamentActions`](../types/index.ts), [`JoinAction`](../types/index.ts), [`JoinActionState`](../types/index.ts), [`SelfAttendanceAction`](../types/index.ts), [`LeaveConsequencePart`](../types/index.ts), [`LeaveConsequence`](../types/index.ts), [`LeaveEventInfo`](../types/index.ts), [`LeaveRosterInfo`](../types/index.ts), [`LeaveViewerInfo`](../types/index.ts), [`LeaveReason`](../types/index.ts), [`ToastAction`](../types/index.ts), [`ToastVariant`](../types/index.ts), [`ToastMessage`](../types/index.ts), [`RemoveTarget`](../types/index.ts), [`EventDialog`](../types/index.ts), [`JoinIntentApi`](../types/index.ts), [`LeaveFlowApi`](../types/index.ts), [`EventRecapApi`](../types/index.ts), [`RemoveDialogApi`](../types/index.ts), [`RosterAction`](../types/index.ts), [`NoShowRowAction`](../types/index.ts), [`RosterMenu`](../types/index.ts), [`RosterActionContext`](../types/index.ts) |
| Profile hooks | [`MyProfile`](../types/index.ts), [`AvatarUploader`](../types/index.ts) |
| Chat hooks / utils | [`SenderProfile`](../types/index.ts), [`ReplySnapshot`](../types/index.ts), [`MessageRecord`](../types/index.ts), [`DebouncedCall`](../types/index.ts), [`PendingSend`](../types/index.ts), [`ConversationLookupRow`](../types/index.ts) |
| Shared component contracts | [`EventCardRsvpHandler`](../types/index.ts), [`RowEventCardRsvpHandler`](../types/index.ts), [`TeamCardActions`](../types/index.ts), [`CheerCounts`](../types/index.ts), [`AnchorRect`](../types/index.ts), [`AnchorMenuOption`](../types/index.ts), [`LocationValue`](../types/index.ts), [`ClubLocationFields`](../types/index.ts) |
| Badges, previews, tournament tabs | [`BadgeStats`](../types/index.ts), [`BadgeAwardPlan`](../types/index.ts), [`EventCardPreviews`](../types/index.ts), [`EventCardPreviewRow`](../types/index.ts), [`FeedSpanRows`](../types/index.ts), [`StoredFeedFilters`](../types/index.ts), [`TournamentTabName`](../types/index.ts) |
| Schelagg court availability and session checks (lib/schelagg, utils/courts) | [`HHMM`](../types/index.ts), [`HHMMRange`](../types/index.ts), [`MinuteRange`](../types/index.ts), [`CourtsCourt`](../types/index.ts), [`CourtsFacility`](../types/index.ts), [`CourtsVenue`](../types/index.ts), [`CourtsError`](../types/index.ts), [`CourtsResponse`](../types/index.ts), [`CourtsData`](../types/index.ts), [`CityNow`](../types/index.ts), [`CourtLane`](../types/index.ts), [`FacilityDay`](../types/index.ts), [`DayOption`](../types/index.ts), [`SessionCheckStatus`](../types/index.ts), [`SessionCheckResult`](../types/index.ts), [`OutsideSessionLookup`](../types/index.ts), [`SessionLinkDecision`](../types/index.ts), [`SessionLinkNotice`](../types/index.ts) |
| Usage metrics (lib/analytics.ts) | [`AnalyticsEventName`](../types/index.ts), [`AnalyticsProps`](../types/index.ts) |
| Legal pages (/terms, /privacy) | [`LegalSpan`](../types/index.ts), [`LegalBlock`](../types/index.ts), [`VenmoLinks`](../types/index.ts) |
| Text size (#43) | [`TextSizeId`](../types/index.ts), [`TextSizeOption`](../types/index.ts), [`WrappingRow`](../types/index.ts), [`TextScaleContextValue`](../types/index.ts) |
| Account deletion (#99) | [`AccountDeletionSuccessor`](../types/index.ts), [`CreditsLost`](../types/index.ts), [`AccountDeletionPlan`](../types/index.ts), [`AccountDeletionBlock`](../types/index.ts), [`WebScrollableRef`](../types/index.ts) |
| Weather on outdoor games (#165) | [`ForecastHour`](../types/index.ts), [`Forecast`](../types/index.ts), [`ForecastWindow`](../types/index.ts), [`ForecastCell`](../types/index.ts), [`ForecastTone`](../types/index.ts), [`ForecastSummary`](../types/index.ts), [`ForecastCourt`](../types/index.ts) |
| Public profile, history, cheers summary (#185) | [`UserProfileData`](../types/index.ts), [`EventHistoryKind`](../types/index.ts), [`PastEventsKind`](../types/index.ts), [`CheersReceived`](../types/index.ts), [`CheersSummary`](../types/index.ts), [`RecoveryLink`](../types/index.ts) |
| Join intent (#229) | [`PendingAction`](../types/index.ts), [`PendingActionTake`](../types/index.ts), [`JoinOffer`](../types/index.ts), [`JoinIntentOutcome`](../types/index.ts) |
| View state in the URL (utils/urlState, hooks/useUrlParam) | [`UrlCodec`](../types/index.ts), [`FeedbackFieldErrors`](../types/index.ts), [`ReportReason`](../types/index.ts), [`ReportContextKind`](../types/index.ts), [`ReportStatus`](../types/index.ts), [`ReportAction`](../types/index.ts), [`ReportUserInput`](../types/index.ts), [`AdminReport`](../types/index.ts), [`ReportsView`](../types/index.ts), [`ReportsPanelProps`](../types/index.ts), [`ReportSheetTarget`](../types/index.ts), [`ReportSheetProps`](../types/index.ts), [`ReportSendAfter`](../types/index.ts), [`ReportSheetSending`](../types/index.ts), [`EventSeed`](../types/index.ts), [`MemberSearchResult`](../types/index.ts) |
| What to bring (#256) | [`BringClaimer`](../types/index.ts), [`BringItem`](../types/index.ts), [`BringItemDraft`](../types/index.ts), [`BringItemAction`](../types/index.ts), [`BringViewer`](../types/index.ts), [`SaveBringItemsArgs`](../types/index.ts), [`ClaimBringItemArgs`](../types/index.ts), [`ReleaseBringItemArgs`](../types/index.ts), [`StartupConfig`](../types/index.ts), [`MyGameRecap`](../types/index.ts), [`YourGameCardProps`](../types/index.ts), [`RecapFooterProps`](../types/index.ts), [`RecapShareTarget`](../types/index.ts) |
| Events calendar (components/events/CalendarPagers.tsx, utils/calendarWeeks.ts, #217) | [`MarkedDates`](../types/index.ts), [`FeedDayPillProps`](../types/index.ts), [`FeedDaySheetProps`](../types/index.ts), [`MonthGridContentProps`](../types/index.ts), [`CrashMarker`](../types/index.ts), [`CrashReport`](../types/index.ts), [`ActiveMention`](../types/index.ts), [`ChatInboxModel`](../types/index.ts), [`ChatInboxProps`](../types/index.ts), [`ChatRoomHeaderProps`](../types/index.ts), [`ChatComposerBandProps`](../types/index.ts), [`ChatComposerProps`](../types/index.ts), [`ChatUnavailableProps`](../types/index.ts), [`ChatDraft`](../types/index.ts), [`ImageViewerProps`](../types/index.ts), [`FeedPrefetchTiming`](../types/index.ts) |
| Court queue for open play (#333) | [`CourtQueueRule`](../types/index.ts), [`CourtQueueGame`](../types/index.ts), [`CourtQueueState`](../types/index.ts), [`CourtQueueSnapshot`](../types/index.ts), [`CourtQueuePlace`](../types/index.ts), [`CourtQueue`](../types/index.ts), [`CourtQueueTally`](../types/index.ts), [`DesktopFeedDay`](../types/index.ts), [`DesktopFeedMonth`](../types/index.ts), [`ColorScheme`](../types/index.ts), [`AppearancePref`](../types/index.ts), [`AppearanceApplied`](../types/index.ts) |
| Sign in / sign up (Nov 2026 redesign) | [`AuthTab`](../types/index.ts), [`AuthScreenProps`](../types/index.ts), [`AuthCtaProps`](../types/index.ts), [`GoogleButtonProps`](../types/index.ts), [`AppleButtonProps`](../types/index.ts), [`VteamMarkProps`](../types/index.ts) |
| Event page (Party invite layout) | [`EventHeroProps`](../types/index.ts), [`EventWhenWhereProps`](../types/index.ts), [`EventWhoIsInProps`](../types/index.ts), [`EventHostNoteProps`](../types/index.ts), [`EventFactChipsProps`](../types/index.ts), [`ShareLinkInput`](../types/index.ts), [`ProgramSheetProps`](../types/index.ts) |
| Pay to join with Squarespace (#448) | [`PaymentLinkRow`](../types/index.ts), [`PaymentHoldRow`](../types/index.ts), [`TeamPassRow`](../types/index.ts), [`TeamSpot`](../types/index.ts), [`PickerPlayer`](../types/index.ts), [`PlayerPickerModel`](../types/index.ts), [`PlayerPickerProps`](../types/index.ts), [`PassChoice`](../types/index.ts), [`RefundChoice`](../types/index.ts), [`RefundOffer`](../types/index.ts), [`RefundRequest`](../types/index.ts), [`PaymentCredit`](../types/index.ts), [`StoreCreditHolder`](../types/index.ts), [`StoreOpenCredits`](../types/index.ts), [`PayHoldState`](../types/index.ts), [`OpenPaymentHold`](../types/index.ts), [`HeldSpotFooter`](../types/index.ts), [`PayToJoinApi`](../types/index.ts), [`PaymentStore`](../types/index.ts), [`EventPaymentRow`](../types/index.ts), [`StoreProduct`](../types/index.ts), [`PayProductPicker`](../types/index.ts), [`HostPayLink`](../types/index.ts), [`UnmatchedPayment`](../types/index.ts), [`HostPayMode`](../types/index.ts), [`HostTeamPass`](../types/index.ts), [`HostPayApi`](../types/index.ts), [`Cursor`](../types/index.ts), [`Page`](../types/index.ts), [`PagedResult`](../types/index.ts), [`NotificationSubLineProps`](../types/index.ts), [`NotificationGroupRowsProps`](../types/index.ts), [`ReminderLeadsSheetProps`](../types/index.ts), [`GameAlertsSheetProps`](../types/index.ts), [`GameAlertsCardProps`](../types/index.ts), [`ChartScrubProps`](../types/index.ts), [`ChartScrubProviderProps`](../types/index.ts), [`ScrubLayerProps`](../types/index.ts), [`ChartReadoutProps`](../types/index.ts) |
| Send a game in chat (Dec 8 2026) | [`SendFace`](../types/index.ts), [`SendGameSheetInput`](../types/index.ts), [`SendGameSheetSlotProps`](../types/index.ts), [`SendGameSheetModel`](../types/index.ts), [`SendGameSheetHook`](../types/index.ts), [`ChatGameEvent`](../types/index.ts), [`ChatGameCardModel`](../types/index.ts), [`ChatGameCardProps`](../types/index.ts), [`ChatGameRow`](../types/index.ts), [`MessagePageRow`](../types/index.ts), [`ChatGameAction`](../types/index.ts), [`ChatReveal`](../types/index.ts), [`DeviceStore`](../types/index.ts), [`WidgetGame`](../types/index.ts), [`WidgetNearby`](../types/index.ts), [`WidgetSnapshot`](../types/index.ts), [`StoreListing`](../types/index.ts), [`StoreUpdate`](../types/index.ts) |

### Constrained string values

The codebase uses string-literal unions and `as const` arrays instead of the
TypeScript `enum` keyword.

| Type or field | Values | Source |
|---|---|---|
| `AccountDeletionBlock` | `reauth_required`, `plan_changed` | [`types/index.ts`](../types/index.ts) |
| `AppearanceApplied` | `unchanged`, `reloading`, `next-launch` | [`types/index.ts`](../types/index.ts) |
| `AppearancePref` | `system`, `light`, `dark` | [`types/index.ts`](../types/index.ts) |
| `AuthTab` | `login`, `register` | [`types/index.ts`](../types/index.ts) |
| `BackButtonProps.variant` | `row`, `pill` | [`types/index.ts`](../types/index.ts) |
| `BadgeStat` | `events_attended_past`, `events_hosted_past`, `cheers_received_total`, `cheers_given_events`, `spike_cheers`, `serve_cheers`, `block_cheers`, `set_cheers`, `dig_pass_cheers`, `communication_cheers`, `beta_active`, `tournament_hosted`, `profile_complete`, `vex_member` | [`constants/badges.ts`](../constants/badges.ts) |
| `BadgeType` | `event_attendee`, `event_host`, `cheers_received`, `cheers_given`, `spike_cheer`, `serve_cheer`, `block_cheer`, `set_cheer`, `dig_pass_cheer`, `communication_cheer`, `beta_tester`, `tournament_director`, `profile_complete`, `vex_spirit` | [`types/index.ts`](../types/index.ts) |
| `CancelEventResult` | `cancelled`, `deleted` | [`types/index.ts`](../types/index.ts) |
| `CardBgType` | `ember`, `frost`, `aurora` | [`types/index.ts`](../types/index.ts) |
| `ChatComposerBandProps.icon` | `return-down-back`, `pencil-outline` | [`types/index.ts`](../types/index.ts) |
| `CheerType` | `spike`, `block`, `serve`, `dig`, `set`, `pass`, `communication` | [`types/index.ts`](../types/index.ts) |
| `ChipProps.role` | `button`, `radio` | [`types/index.ts`](../types/index.ts) |
| `ChipProps.size` | `default`, `touch` | [`types/index.ts`](../types/index.ts) |
| `ChipVariant` | `solid`, `tint` | [`types/index.ts`](../types/index.ts) |
| `ClubPollKind` | `text`, `time` | [`types/index.ts`](../types/index.ts) |
| `ColorScheme` | `light`, `dark` | [`types/index.ts`](../types/index.ts) |
| `ConversationType` | `dm`, `club` | [`types/index.ts`](../types/index.ts) |
| `EventCardRsvpHandler` | `join`, `leave` | [`types/index.ts`](../types/index.ts) |
| `EventHistoryKind` | `attended`, `hosted-past`, `hosted-upcoming` | [`types/index.ts`](../types/index.ts) |
| `EventPreviewState` | `upcoming`, `cancelled`, `ended`, `missing` | [`types/index.ts`](../types/index.ts) |
| `FeedbackKind` | `feature`, `bug` | [`types/index.ts`](../types/index.ts) |
| `FeedbackPriority` | `low`, `medium`, `high` | [`types/index.ts`](../types/index.ts) |
| `FeedFilter` | `all`, `open_play`, `tournament` | [`types/index.ts`](../types/index.ts) |
| `FeedRsvpAction` | `join`, `leave` | [`types/index.ts`](../types/index.ts) |
| `ForecastTone` | `neutral`, `rain`, `heat` | [`types/index.ts`](../types/index.ts) |
| `ForecastWindow` | `show`, `later` | [`types/index.ts`](../types/index.ts) |
| `FriendButtonOptions.from` | `profile`, `recap`, `friends` | [`types/index.ts`](../types/index.ts) |
| `FriendsGoingLineProps.tone` | `onDark`, `onCard` | [`types/index.ts`](../types/index.ts) |
| `FriendStatus` | `none`, `requested`, `incoming`, `friends` | [`types/index.ts`](../types/index.ts) |
| `GameAlertFilterKey` | `surfaces`, `levels`, `times` | [`types/index.ts`](../types/index.ts) |
| `GameAlertSurface` | `indoor`, `sand`, `grass` | [`types/index.ts`](../types/index.ts) |
| `GameAlertTime` | `weekday_evening`, `weekday_day`, `weekend` | [`types/index.ts`](../types/index.ts) |
| `GameRemoval` | `cancel`, `delete` | [`types/index.ts`](../types/index.ts) |
| `HiddenFeedKind` | `item`, `venue`, `host`, `type` | [`types/index.ts`](../types/index.ts) |
| `HostFormField` | `title`, `location`, `date`, `price`, `repeat` | [`types/index.ts`](../types/index.ts) |
| `HostPayMode` | `free`, `squarespace`, `venmo` | [`types/index.ts`](../types/index.ts) |
| `InboxBucket` | `today`, `yesterday`, `week`, `earlier` | [`types/index.ts`](../types/index.ts) |
| `JoinAction` | `leave`, `leave-waitlist`, `cancel-request`, `rerequest`, `waitlist`, `request`, `join` | [`types/index.ts`](../types/index.ts) |
| `JoinIntentOutcome` | `joined`, `not_now`, `skipped`, `expired` | [`types/index.ts`](../types/index.ts) |
| `JoinOffer` | `join`, `waitlist`, `request` | [`types/index.ts`](../types/index.ts) |
| `LeaveConsequence.kind` | `waitlist`, `full`, `open`, `team`, `approval`, `hostNotified`, `paid`, `points` | [`types/index.ts`](../types/index.ts) |
| `LeaveReason` | `something_came_up`, `sick`, `injured`, `work` | [`types/index.ts`](../types/index.ts) |
| `MembershipType` | `open`, `invite` | [`types/index.ts`](../types/index.ts) |
| `Message` | `messages`, `mentions` | [`types/index.ts`](../types/index.ts) |
| `MyEventStatus` | `hosting`, `attending`, `waitlisted`, `requested` | [`types/index.ts`](../types/index.ts) |
| `NOTIFICATION_TYPES / NotificationType` | `tournament_team_invite`, `tournament_join_request`, `tournament_join_accepted`, `tournament_join_declined`, `tournament_free_agent_assigned`, `tournament_mention`, `chat_mention`, `report_resolved`, `moderation_warning`, `payment_hold`, `refund_request`, `refund_resolved`, `added_to_game`, `removed_from_game`, `teammate_left`, `team_spots_open`, `credit_expiring`, `credit_expired` | [`types/index.ts`](../types/index.ts) |
| `NotificationGroup.color` | `primaryText`, `cool`, `success`, `hot`, `warning`, `warm` | [`types/index.ts`](../types/index.ts) |
| `NotificationGroupId` | `my_games`, `messages`, `new_games`, `friends`, `hosting`, `clubs`, `badges` | [`types/index.ts`](../types/index.ts) |
| `PassChoice` | `individual`, `team` | [`types/index.ts`](../types/index.ts) |
| `PayHoldState` | `none`, `held`, `checking`, `paid`, `released` | [`types/index.ts`](../types/index.ts) |
| `PaymentHoldRow.paid_with` | `squarespace`, `credit` | [`types/index.ts`](../types/index.ts) |
| `PlayedWithCardProps.surface` | `recap`, `friends` | [`types/index.ts`](../types/index.ts) |
| `ProfileBorder` | `bronze`, `gold`, `gradient` | [`types/index.ts`](../types/index.ts) |
| `PushOnlyPrefKey` | `all`, `chat_message` | [`types/index.ts`](../types/index.ts) |
| `RecapShareTarget` | `native`, `web-share`, `download` | [`types/index.ts`](../types/index.ts) |
| `RecoveryLink` | `recovery`, `expired` | [`types/index.ts`](../types/index.ts) |
| `RecurrenceCadence` | `weekly`, `biweekly`, `monthly` | [`constants/events.ts`](../constants/events.ts) |
| `RefundChoice` | `credit`, `refund`, `none` | [`types/index.ts`](../types/index.ts) |
| `RefundRequest.status` | `open`, `refunded`, `credited`, `declined` | [`types/index.ts`](../types/index.ts) |
| `ReportAction` | `dismiss`, `warn`, `suspend` | [`types/index.ts`](../types/index.ts) |
| `ReportContextKind` | `profile`, `dm`, `message`, `event_comment`, `club_post`, `club` | [`types/index.ts`](../types/index.ts) |
| `ReportReason` | `harassment`, `hate`, `spam`, `unsafe_play`, `fake_profile`, `other` | [`types/index.ts`](../types/index.ts) |
| `ReportStatus` | `open`, `dismissed`, `warned`, `suspended` | [`types/index.ts`](../types/index.ts) |
| `ReportsView.status` | `open`, `all` | [`types/index.ts`](../types/index.ts) |
| `RosterAction.key` | `message`, `message-adder`, `profile`, `no-show`, `remove` | [`types/index.ts`](../types/index.ts) |
| `SavedFilterSheetProps.mode` | `new`, `edit` | [`types/index.ts`](../types/index.ts) |
| `ScheduleMatch.stage` | `pool_play`, `bracket`, `round_robin` | [`types/index.ts`](../types/index.ts) |
| `SearchScope` | `upcoming`, `mine_past` | [`types/index.ts`](../types/index.ts) |
| `SelfAttendanceAction` | `join`, `leave`, `joinWaitlist`, `leaveWaitlist`, `requestToJoin`, `cancelRequest`, `rerequest` | [`types/index.ts`](../types/index.ts) |
| `SessionCheckStatus` | `scheduled`, `canceled`, `changed`, `gone`, `unknown` | [`types/index.ts`](../types/index.ts) |
| `Surface` | `indoor`, `sand`, `grass` | [`types/index.ts`](../types/index.ts) |
| `TeamMode` | `random`, `balanced` | [`types/index.ts`](../types/index.ts) |
| `TeamSpot.kind` | `name`, `player` | [`types/index.ts`](../types/index.ts) |
| `TextSizeId` | `small`, `default`, `large`, `xlarge`, `huge`, `largest` | [`types/index.ts`](../types/index.ts) |
| `ToastVariant` | `error`, `warning`, `success`, `info` | [`types/index.ts`](../types/index.ts) |
| `TourId` | `intro`, `scorekeeper`, `scorekeeperExample` | [`types/index.ts`](../types/index.ts) |
| `TournamentBracketType` | `single`, `double` | [`types/index.ts`](../types/index.ts) |
| `TournamentFormat` | `pool_play`, `bracket`, `pool_bracket`, `round_robin` | [`types/index.ts`](../types/index.ts) |
| `TournamentFormField` | `title`, `startDate`, `startTime`, `registrationDeadline`, `teamSize`, `roster`, `price` | [`types/index.ts`](../types/index.ts) |
| `TournamentJoinRequestStatus` | `pending`, `approved`, `declined` | [`types/index.ts`](../types/index.ts) |
| `TournamentMatchStatus` | `scheduled`, `in_progress`, `completed`, `forfeit` | [`types/index.ts`](../types/index.ts) |
| `TournamentPhase` | `bracket`, `losers`, `final` | [`types/index.ts`](../types/index.ts) |
| `TournamentSaveStatus` | `draft`, `published` | [`types/index.ts`](../types/index.ts) |
| `TournamentStage` | `pool_play`, `bracket`, `round_robin` | [`types/index.ts`](../types/index.ts) |
| `TournamentStatus` | `draft`, `published`, `in_progress`, `completed`, `cancelled` | [`types/index.ts`](../types/index.ts) |
| `TournamentTeamInvitationStatus` | `pending`, `accepted`, `declined` | [`types/index.ts`](../types/index.ts) |
| `TournamentTeamMode` | `captains`, `solo` | [`types/index.ts`](../types/index.ts) |
| `TournamentTeamStatus` | `registered`, `waitlisted`, `free_agent`, `disqualified` | [`types/index.ts`](../types/index.ts) |
| `TourPlacement` | `auto`, `top`, `bottom` | [`types/index.ts`](../types/index.ts) |
| `TourSource` | `banner`, `profile_menu`, `first_use`, `help_button`, `other` | [`types/index.ts`](../types/index.ts) |
| `VolleyballPosition` | `setter`, `libero`, `outside_hitter`, `defensive_specialist`, `opposite_hitter`, `middle_blocker` | [`types/index.ts`](../types/index.ts) |
| `WebPushEnv.permission` | `default`, `granted`, `denied` | [`types/index.ts`](../types/index.ts) |
| `WebPushState` | `unsupported`, `needs-install`, `ask`, `on`, `blocked` | [`types/index.ts`](../types/index.ts) |
| `WizardTextBoxProps.keyboardType` | `default`, `numeric`, `decimal-pad` | [`types/index.ts`](../types/index.ts) |
<!-- END GENERATED: code-inventory -->

## Storage contracts

| Bucket | Visibility/use | Database representation |
|---|---|---|
| `avatars` | The active client treats profile photos as public and constructs public object/render URLs | `profiles.avatar_url` normally stores an object path; legacy HTTPS URLs are also accepted |
| `club-avatars` | Club avatar/cover uploads | `clubs.avatar_url` or `clubs.cover_url` stores the object path |
| `chat-images` | Public message images | `messages.image_url` stores the generated public URL |
| `badges` | Public badge artwork referenced by constants | Full public URLs are embedded in badge definitions |

Bucket names are centralized in
[`constants/storage.ts`](../constants/storage.ts). Active avatar URL resolution
is in [`utils/index.ts:284`](../utils/index.ts#L284).

## Known contract gaps to resolve before schema work

These are repository observations, not assumptions about the current live
database:

1. The repository itself says checked-in migrations are not synchronized with
   applied production history ([`CONTRIBUTING.md:150`](../CONTRIBUTING.md#L150)).
   Do not replay this folder as a complete schema or infer that an absent SQL
   definition is absent in production.
2. The notification migration constrains `kudos_received` and says clients do
   not insert inbox rows
   ([`supabase/migrations/20260402120000_notifications_inbox.sql:12`](../supabase/migrations/20260402120000_notifications_inbox.sql#L12)),
   while the current TypeScript enum uses `cheers_received` and current client
   paths directly insert several notification types
   ([`types/index.ts:51`](../types/index.ts#L51),
   [`app/(app)/event/[id].tsx:627`](../app/%28app%29/event/%5Bid%5D.tsx#L627)).
   The live constraint/policies must be inspected before editing this contract.
3. Event create/edit writes `latitude` and `longitude`, but the base `Event`
   type does not declare them
   ([`app/(app)/host.tsx:278`](../app/%28app%29/host.tsx#L278),
   [`types/index.ts:102`](../types/index.ts#L102)).
4. Current tournament code reads and writes fields/tables such as
   `venmo_handle`, scheduling columns, `is_approved`, comments, prizes,
   invitations, and join requests that are not all represented in the one
   checked-in tournament migration
   ([`types/index.ts:578`](../types/index.ts#L578),
   [`supabase/migrations/20260423120000_tournaments.sql:3`](../supabase/migrations/20260423120000_tournaments.sql#L3)).
5. Avatar privacy comments and implementation disagree. `types/index.ts` and
   `constants/storage.ts` describe a private bucket and signed URL lifetime,
   but the active resolver and splash prefetch build `/object/public` and
   `/render/image/public` URLs; there is no `createSignedUrl` call
   ([`types/index.ts:33`](../types/index.ts#L33),
   [`constants/storage.ts:7`](../constants/storage.ts#L7),
   [`utils/index.ts:290`](../utils/index.ts#L290),
   [`app/_layout.tsx:32`](../app/_layout.tsx#L32)). Confirm the live bucket's
   intended privacy before changing uploads or URL handling.
6. Because response types are handwritten and many queries are embedded in
   screens, changing a column or relationship requires checking the query
   projection, its cast, the shared type, the rendered consumers, RLS, and old
   installed native clients together.

For future contract changes, the safest order is: inspect the live schema and
policies; add backward-compatible database fields/functions; update shared
types and centralized projections; update consumers; then attach test evidence
covering the final request/response path.
