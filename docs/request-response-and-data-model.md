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
  [`utils/eventCardPreviews.ts`](../utils/eventCardPreviews.ts)). The
  preview RPC is `SECURITY INVOKER`, so it retains the caller's database
  permissions
  ([`supabase/migrations/20260811030000_event_card_attendee_previews_rpc.sql:2`](../supabase/migrations/20260811030000_event_card_attendee_previews_rpc.sql#L2)).
- `useMonthEvents` performs the event and tournament reads in parallel over a
  month span, normalizes tournaments into the `EventWithDetails` card shape, and
  marks them with the UI-only `_isTournament` flag
  ([`hooks/feed/fallback.ts`](../hooks/feed/fallback.ts),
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
>
> Inventory fingerprint: `f8c1762a46cc`

This inventory is generated from the repository's TypeScript and SQL. It is the
fast lookup layer; the surrounding prose explains intent and relationships.

### Direct table and view calls

<details>
<summary>57 tables/views referenced by code</summary>

| Table or view | Frontend/server call sites |
|---|---|
| `ad_banners` | [`lib/startupConfig.ts:28`](../lib/startupConfig.ts#L28) |
| `app_admins` | [`supabase/functions/generate-badge-art/index.ts:82`](../supabase/functions/generate-badge-art/index.ts#L82) |
| `app_config` | [`lib/startupConfig.ts:24`](../lib/startupConfig.ts#L24) |
| `app_events` | [`lib/analytics.ts:231`](../lib/analytics.ts#L231) |
| `badge_art` | [`hooks/useBadgeArt.ts:26`](../hooks/useBadgeArt.ts#L26)<br>[`supabase/functions/generate-badge-art/index.ts:130`](../supabase/functions/generate-badge-art/index.ts#L130) |
| `chat_silences` | [`hooks/useSilencedUsers.ts:27`](../hooks/useSilencedUsers.ts#L27)<br>[`supabase/functions/send-chat-push/handler.ts:143`](../supabase/functions/send-chat-push/handler.ts#L143) |
| `cheers` | [`hooks/event/useEventCheers.ts:16`](../hooks/event/useEventCheers.ts#L16)<br>[`hooks/useCheersSummary.ts:12`](../hooks/useCheersSummary.ts#L12)<br>[`hooks/useMyGameRecap.ts:18`](../hooks/useMyGameRecap.ts#L18)<br>[`hooks/useMyProfile.ts:72`](../hooks/useMyProfile.ts#L72)<br>[`hooks/useUserProfile.ts:21`](../hooks/useUserProfile.ts#L21)<br>[`utils/badges.ts:41`](../utils/badges.ts#L41) |
| `club_members` | [`hooks/chat/useClubMentionables.ts:24`](../hooks/chat/useClubMentionables.ts#L24)<br>[`hooks/club/useClubMembership.ts:16`](../hooks/club/useClubMembership.ts#L16)<br>[`hooks/host/useHostContext.ts:27`](../hooks/host/useHostContext.ts#L27)<br>[`hooks/tournament/useTournamentDraft.ts:18`](../hooks/tournament/useTournamentDraft.ts#L18) |
| `club_post_comments` | [`hooks/club/clubPostWrites.ts:16`](../hooks/club/clubPostWrites.ts#L16) |
| `club_post_likes` | [`hooks/club/clubPostWrites.ts:10`](../hooks/club/clubPostWrites.ts#L10) |
| `club_posts` | [`hooks/club/clubPostWrites.ts:21`](../hooks/club/clubPostWrites.ts#L21)<br>[`hooks/useClub.ts:72`](../hooks/useClub.ts#L72) |
| `clubs` | [`app/(app)/(tabs)/(main)/clubs.tsx:68`](../app/%28app%29/%28tabs%29/%28main%29/clubs.tsx#L68)<br>[`app/(app)/club/create.tsx:67`](../app/%28app%29/club/create.tsx#L67)<br>[`hooks/club/useClubEdit.ts:45`](../hooks/club/useClubEdit.ts#L45)<br>[`hooks/club/useClubMedia.ts:18`](../hooks/club/useClubMedia.ts#L18)<br>[`hooks/club/useDeleteClub.ts:13`](../hooks/club/useDeleteClub.ts#L13)<br>[`hooks/useClub.ts:54`](../hooks/useClub.ts#L54) |
| `conversation_members` | [`supabase/functions/send-chat-push/handler.ts:127`](../supabase/functions/send-chat-push/handler.ts#L127) |
| `conversations` | [`hooks/useConversations.ts:276`](../hooks/useConversations.ts#L276)<br>[`supabase/functions/send-chat-push/handler.ts:126`](../supabase/functions/send-chat-push/handler.ts#L126) |
| `event_attendee_denials` | [`hooks/event/useMyDenialReason.ts:8`](../hooks/event/useMyDenialReason.ts#L8) |
| `event_attendees` | [`hooks/event/useEventAttendance.ts:110`](../hooks/event/useEventAttendance.ts#L110)<br>[`hooks/event/useEventTeams.ts:92`](../hooks/event/useEventTeams.ts#L92)<br>[`hooks/feed/useFeedRsvp.ts:66`](../hooks/feed/useFeedRsvp.ts#L66)<br>[`hooks/useMyGameRecap.ts:19`](../hooks/useMyGameRecap.ts#L19)<br>[`hooks/useMyUpcomingEvents.ts:100`](../hooks/useMyUpcomingEvents.ts#L100)<br>[`utils/badges.ts:25`](../utils/badges.ts#L25) |
| `event_cohosts` | [`hooks/event/useCohosts.ts:54`](../hooks/event/useCohosts.ts#L54)<br>[`hooks/event/useEventData.ts:62`](../hooks/event/useEventData.ts#L62) |
| `event_comments` | [`hooks/event/useEventComments.ts:41`](../hooks/event/useEventComments.ts#L41)<br>[`hooks/event/useEventData.ts:82`](../hooks/event/useEventData.ts#L82) |
| `event_court_queues` | [`hooks/event/useCourtQueue.ts:51`](../hooks/event/useCourtQueue.ts#L51) |
| `event_guests` | [`hooks/event/useEventAttendance.ts:336`](../hooks/event/useEventAttendance.ts#L336)<br>[`hooks/event/useEventData.ts:52`](../hooks/event/useEventData.ts#L52)<br>[`hooks/event/useEventTeams.ts:103`](../hooks/event/useEventTeams.ts#L103) |
| `event_guests_attending` | [`hooks/event/useEventData.ts:44`](../hooks/event/useEventData.ts#L44) |
| `event_payments` | [`hooks/event/useEventPayments.ts:13`](../hooks/event/useEventPayments.ts#L13) |
| `events` | [`hooks/event/useDeleteEvent.ts:14`](../hooks/event/useDeleteEvent.ts#L14)<br>[`hooks/event/useEventData.ts:31`](../hooks/event/useEventData.ts#L31)<br>[`hooks/feed/fallback.ts:26`](../hooks/feed/fallback.ts#L26)<br>[`hooks/host/useHostContext.ts:44`](../hooks/host/useHostContext.ts#L44)<br>[`hooks/host/useHostForm.ts:63`](../hooks/host/useHostForm.ts#L63)<br>[`hooks/useClub.ts:46`](../hooks/useClub.ts#L46)<br>+5 more files |
| `external_programs` | [`hooks/useExternalPrograms.ts:17`](../hooks/useExternalPrograms.ts#L17) |
| `external_sessions` | [`hooks/feed/fallback.ts:62`](../hooks/feed/fallback.ts#L62)<br>[`hooks/useOutsideSession.ts:17`](../hooks/useOutsideSession.ts#L17)<br>[`utils/alsoOnQuery.ts:21`](../utils/alsoOnQuery.ts#L21) |
| `feedback_submissions` | [`app/(app)/(tabs)/settings/feedback.tsx:71`](../app/%28app%29/%28tabs%29/settings/feedback.tsx#L71)<br>[`supabase/functions/send-feedback-email/handler.ts:88`](../supabase/functions/send-feedback-email/handler.ts#L88) |
| `friend_requests` | [`hooks/useFriends.ts:37`](../hooks/useFriends.ts#L37) |
| `friendships` | [`hooks/useFriends.ts:36`](../hooks/useFriends.ts#L36) |
| `major_cities` | [`hooks/useMajorCities.ts:10`](../hooks/useMajorCities.ts#L10) |
| `message_reactions` | [`hooks/useMessages.ts:431`](../hooks/useMessages.ts#L431) |
| `messages` | [`hooks/useMessages.ts:85`](../hooks/useMessages.ts#L85)<br>[`hooks/useOpenDm.ts:45`](../hooks/useOpenDm.ts#L45) |
| `notifications` | [`hooks/event/useCohosts.ts:66`](../hooks/event/useCohosts.ts#L66)<br>[`hooks/event/useEventAttendance.ts:91`](../hooks/event/useEventAttendance.ts#L91)<br>[`hooks/useNotifications.ts:35`](../hooks/useNotifications.ts#L35)<br>[`utils/badges.ts:233`](../utils/badges.ts#L233) |
| `point_balances` | [`hooks/usePoints.ts:24`](../hooks/usePoints.ts#L24) |
| `point_events` | [`hooks/useMyGameRecap.ts:17`](../hooks/useMyGameRecap.ts#L17) |
| `profiles` | [`app/(auth)/register.tsx:66`](../app/%28auth%29/register.tsx#L66)<br>[`components/settings/ReclubImportCard.tsx:80`](../components/settings/ReclubImportCard.tsx#L80)<br>[`hooks/event/useEventData.ts:110`](../hooks/event/useEventData.ts#L110)<br>[`hooks/tournament/api.ts:225`](../hooks/tournament/api.ts#L225)<br>[`hooks/useMessages.ts:68`](../hooks/useMessages.ts#L68)<br>[`hooks/useMyProfile.ts:112`](../hooks/useMyProfile.ts#L112)<br>+5 more files |
| `program_free_agents` | [`hooks/useFreeAgents.ts:39`](../hooks/useFreeAgents.ts#L39) |
| `push_receipts` | [`supabase/functions/check-push-receipts/handler.ts:42`](../supabase/functions/check-push-receipts/handler.ts#L42)<br>[`supabase/functions/send-chat-push/handler.ts:225`](../supabase/functions/send-chat-push/handler.ts#L225)<br>[`supabase/functions/send-notification-push/handler.ts:174`](../supabase/functions/send-notification-push/handler.ts#L174) |
| `push_tokens` | [`supabase/functions/check-push-receipts/handler.ts:87`](../supabase/functions/check-push-receipts/handler.ts#L87)<br>[`supabase/functions/send-chat-push/handler.ts:152`](../supabase/functions/send-chat-push/handler.ts#L152)<br>[`supabase/functions/send-notification-push/handler.ts:109`](../supabase/functions/send-notification-push/handler.ts#L109)<br>[`utils/pushNotifications.ts:101`](../utils/pushNotifications.ts#L101)<br>[`utils/pushNotifications.web.ts:66`](../utils/pushNotifications.web.ts#L66) |
| `rate_limits` | [`supabase/functions/login-with-username/handler.ts:67`](../supabase/functions/login-with-username/handler.ts#L67) |
| `sponsored_events` | [`lib/startupConfig.ts:31`](../lib/startupConfig.ts#L31) |
| `tags` | [`hooks/useTags.ts:14`](../hooks/useTags.ts#L14) |
| `tournament_clubs` | [`hooks/tournament/useTournamentDraft.ts:30`](../hooks/tournament/useTournamentDraft.ts#L30) |
| `tournament_comments` | [`hooks/tournament/api.ts:163`](../hooks/tournament/api.ts#L163) |
| `tournament_matches` | [`hooks/tournament/api.ts:192`](../hooks/tournament/api.ts#L192) |
| `tournament_pools` | [`hooks/tournament/api.ts:201`](../hooks/tournament/api.ts#L201) |
| `tournament_prizes` | [`hooks/tournament/api.ts:136`](../hooks/tournament/api.ts#L136) |
| `tournament_rules` | [`hooks/tournament/api.ts:110`](../hooks/tournament/api.ts#L110) |
| `tournament_sets` | [`hooks/tournament/api.ts:447`](../hooks/tournament/api.ts#L447) |
| `tournament_team_invitations` | [`hooks/tournament/api.ts:231`](../hooks/tournament/api.ts#L231) |
| `tournament_team_join_requests` | [`hooks/tournament/api.ts:235`](../hooks/tournament/api.ts#L235) |
| `tournament_team_members` | [`hooks/tournament/api.ts:227`](../hooks/tournament/api.ts#L227) |
| `tournament_teams` | [`hooks/tournament/api.ts:148`](../hooks/tournament/api.ts#L148)<br>[`hooks/tournament/useMakeTeams.ts:27`](../hooks/tournament/useMakeTeams.ts#L27) |
| `tournament_trophies` | [`hooks/tournament/api.ts:498`](../hooks/tournament/api.ts#L498) |
| `tournaments` | [`hooks/feed/fallback.ts:53`](../hooks/feed/fallback.ts#L53)<br>[`hooks/tournament/api.ts:125`](../hooks/tournament/api.ts#L125)<br>[`hooks/tournament/useMakeTeams.ts:26`](../hooks/tournament/useMakeTeams.ts#L26)<br>[`hooks/useTournamentList.ts:22`](../hooks/useTournamentList.ts#L22) |
| `user_badges` | [`hooks/useBadges.ts:53`](../hooks/useBadges.ts#L53)<br>[`hooks/useUserProfile.ts:22`](../hooks/useUserProfile.ts#L22)<br>[`utils/badges.ts:186`](../utils/badges.ts#L186) |
| `user_event_templates` | [`app/(app)/host.tsx:145`](../app/%28app%29/host.tsx#L145)<br>[`hooks/host/useHostContext.ts:61`](../hooks/host/useHostContext.ts#L61) |
| `user_settings` | [`hooks/useHiddenFeed.ts:28`](../hooks/useHiddenFeed.ts#L28)<br>[`hooks/useMyProfile.ts:127`](../hooks/useMyProfile.ts#L127)<br>[`hooks/useUserSettings.ts:26`](../hooks/useUserSettings.ts#L26)<br>[`supabase/functions/send-notification-push/handler.ts:107`](../supabase/functions/send-notification-push/handler.ts#L107) |

</details>

### Database RPC calls

| RPC | Call sites | SQL definition |
|---|---|---|
| `accept_tournament_invite` | [`hooks/tournament/api.ts:289`](../hooks/tournament/api.ts#L289) | [`supabase/migrations/20261025120000_tournament_rpcs.sql:18`](../supabase/migrations/20261025120000_tournament_rpcs.sql#L18) |
| `admin_metrics_events` | [`hooks/useAdminMetrics.ts:62`](../hooks/useAdminMetrics.ts#L62) | [`supabase/migrations/20261111150000_admin_metrics_events.sql:12`](../supabase/migrations/20261111150000_admin_metrics_events.sql#L12)<br>[`supabase/migrations/20261124030000_metrics_skip_bot_sessions.down.sql:168`](../supabase/migrations/20261124030000_metrics_skip_bot_sessions.down.sql#L168)<br>[`supabase/migrations/20261124030000_metrics_skip_bot_sessions.sql:175`](../supabase/migrations/20261124030000_metrics_skip_bot_sessions.sql#L175) |
| `admin_metrics_overview` | [`hooks/useAdminMetrics.ts:52`](../hooks/useAdminMetrics.ts#L52) | [`supabase/migrations/20261111120000_admin_metrics.sql:33`](../supabase/migrations/20261111120000_admin_metrics.sql#L33)<br>[`supabase/migrations/20261112090000_metrics_excluded_users.down.sql:4`](../supabase/migrations/20261112090000_metrics_excluded_users.down.sql#L4)<br>[`supabase/migrations/20261112090000_metrics_excluded_users.sql:27`](../supabase/migrations/20261112090000_metrics_excluded_users.sql#L27)<br>[`supabase/migrations/20261124030000_metrics_skip_bot_sessions.down.sql:3`](../supabase/migrations/20261124030000_metrics_skip_bot_sessions.down.sql#L3)<br>[`supabase/migrations/20261124030000_metrics_skip_bot_sessions.sql:7`](../supabase/migrations/20261124030000_metrics_skip_bot_sessions.sql#L7) |
| `admin_online_now` | [`hooks/useAdminMetrics.ts:73`](../hooks/useAdminMetrics.ts#L73) | [`supabase/migrations/20261111120000_admin_metrics.sql:200`](../supabase/migrations/20261111120000_admin_metrics.sql#L200) |
| `admin_reports` | [`hooks/useAdminMetrics.ts:144`](../hooks/useAdminMetrics.ts#L144) | [`supabase/migrations/20261113010000_user_reports.sql:123`](../supabase/migrations/20261113010000_user_reports.sql#L123) |
| `admin_resolve_report` | [`hooks/useAdminMetrics.ts:154`](../hooks/useAdminMetrics.ts#L154) | [`supabase/migrations/20261113010000_user_reports.sql:157`](../supabase/migrations/20261113010000_user_reports.sql#L157) |
| `admin_retention` | [`hooks/useAdminMetrics.ts:113`](../hooks/useAdminMetrics.ts#L113) | [`supabase/migrations/20261111120000_admin_metrics.sql:268`](../supabase/migrations/20261111120000_admin_metrics.sql#L268) |
| `admin_traffic_series` | [`hooks/useAdminMetrics.ts:94`](../hooks/useAdminMetrics.ts#L94) | [`supabase/migrations/20261120030000_admin_traffic_series.sql:10`](../supabase/migrations/20261120030000_admin_traffic_series.sql#L10) |
| `admin_user_activity` | [`hooks/useAdminMetrics.ts:134`](../hooks/useAdminMetrics.ts#L134) | [`supabase/migrations/20261111120000_admin_metrics.sql:427`](../supabase/migrations/20261111120000_admin_metrics.sql#L427) |
| `admin_users` | [`hooks/useAdminMetrics.ts:125`](../hooks/useAdminMetrics.ts#L125) | [`supabase/migrations/20261111120000_admin_metrics.sql:339`](../supabase/migrations/20261111120000_admin_metrics.sql#L339) |
| `app_heartbeat` | [`lib/analytics.ts:306`](../lib/analytics.ts#L306) | [`supabase/migrations/20261110230000_usage_sessions.sql:74`](../supabase/migrations/20261110230000_usage_sessions.sql#L74) |
| `cancel_friend_request` | [`hooks/useFriends.ts:71`](../hooks/useFriends.ts#L71) | [`supabase/migrations/20261028203837_friends.sql:256`](../supabase/migrations/20261028203837_friends.sql#L256) |
| `check_rate_limit` | [`supabase/functions/login-with-username/handler.ts:140`](../supabase/functions/login-with-username/handler.ts#L140) | [`supabase/migrations/20261028120200_rate_limit_core.sql:19`](../supabase/migrations/20261028120200_rate_limit_core.sql#L19) |
| `claim_bring_item` | [`hooks/event/useEventBringList.ts:49`](../hooks/event/useEventBringList.ts#L49) | [`supabase/migrations/20261112190000_event_bring_items.sql:214`](../supabase/migrations/20261112190000_event_bring_items.sql#L214) |
| `complete_tournament` | [`hooks/tournament/api.ts:488`](../hooks/tournament/api.ts#L488) | [`supabase/migrations/20261028205312_tournament_trophies.sql:67`](../supabase/migrations/20261028205312_tournament_trophies.sql#L67) |
| `create_club_poll` | [`hooks/useClubPollActions.ts:26`](../hooks/useClubPollActions.ts#L26) | [`supabase/migrations/20261113180000_club_polls.sql:86`](../supabase/migrations/20261113180000_club_polls.sql#L86) |
| `current_user_is_admin` | [`hooks/useAdminMetrics.ts:33`](../hooks/useAdminMetrics.ts#L33) | [`supabase/migrations/20261028170100_ads.sql:18`](../supabase/migrations/20261028170100_ads.sql#L18) |
| `delete_account` | [`supabase/functions/delete-account/handler.ts:84`](../supabase/functions/delete-account/handler.ts#L84) | [`supabase/migrations/20261028130000_account_deletion.sql:190`](../supabase/migrations/20261028130000_account_deletion.sql#L190) |
| `find_or_create_dm` | [`hooks/useOpenDm.ts:70`](../hooks/useOpenDm.ts#L70) | [`supabase/migrations/20261028140000_rate_limits.down.sql:5`](../supabase/migrations/20261028140000_rate_limits.down.sql#L5)<br>[`supabase/migrations/20261028140000_rate_limits.sql:66`](../supabase/migrations/20261028140000_rate_limits.sql#L66) |
| `get_account_deletion_preview` | [`hooks/useAccountDeletion.ts:18`](../hooks/useAccountDeletion.ts#L18) | [`supabase/migrations/20261028130000_account_deletion.sql:166`](../supabase/migrations/20261028130000_account_deletion.sql#L166) |
| `get_ad_free_status` | [`hooks/useAdFree.ts:25`](../hooks/useAdFree.ts#L25) | [`supabase/migrations/20261028170200_ad_free_redeem.sql:48`](../supabase/migrations/20261028170200_ad_free_redeem.sql#L48) |
| `get_email_by_username` | [`supabase/functions/login-with-username/handler.ts:161`](../supabase/functions/login-with-username/handler.ts#L161) | Not checked in |
| `get_event_bring_list` | [`hooks/event/useEventBringList.ts:16`](../hooks/event/useEventBringList.ts#L16) | [`supabase/migrations/20261112190000_event_bring_items.sql:78`](../supabase/migrations/20261112190000_event_bring_items.sql#L78) |
| `get_event_card_attendee_previews` | [`utils/eventCardPreviews.ts:35`](../utils/eventCardPreviews.ts#L35) | [`supabase/migrations/20260811030000_event_card_attendee_previews_rpc.sql:2`](../supabase/migrations/20260811030000_event_card_attendee_previews_rpc.sql#L2) |
| `get_feed_span` | [`hooks/feed/fetch.ts:83`](../hooks/feed/fetch.ts#L83) | [`supabase/migrations/20261025220000_get_feed_span.sql:33`](../supabase/migrations/20261025220000_get_feed_span.sql#L33) |
| `get_friends_going` | [`hooks/useFriendsGoing.ts:37`](../hooks/useFriendsGoing.ts#L37) | [`supabase/migrations/20261028203837_friends.sql:354`](../supabase/migrations/20261028203837_friends.sql#L354) |
| `get_my_conversations` | [`hooks/useConversations.ts:36`](../hooks/useConversations.ts#L36) | Not checked in |
| `get_public_tournament` | [`hooks/tournament/api.ts:214`](../hooks/tournament/api.ts#L214) | [`supabase/migrations/20261119030000_public_tournament.sql:88`](../supabase/migrations/20261119030000_public_tournament.sql#L88) |
| `link_poll_event` | [`app/(app)/host.tsx:138`](../app/%28app%29/host.tsx#L138) | [`supabase/migrations/20261113180000_club_polls.sql:217`](../supabase/migrations/20261113180000_club_polls.sql#L217) |
| `mark_all_notifications_read` | [`hooks/useNotifications.ts:106`](../hooks/useNotifications.ts#L106) | [`supabase/migrations/20260402120000_notifications_inbox.sql:112`](../supabase/migrations/20260402120000_notifications_inbox.sql#L112) |
| `mark_conversation_read` | [`hooks/useConversations.ts:118`](../hooks/useConversations.ts#L118) | Not checked in |
| `mark_notification_read` | [`hooks/useNotifications.ts:93`](../hooks/useNotifications.ts#L93) | [`supabase/migrations/20260402120000_notifications_inbox.sql:98`](../supabase/migrations/20260402120000_notifications_inbox.sql#L98) |
| `post_solo_teams` | [`hooks/tournament/useMakeTeams.ts:61`](../hooks/tournament/useMakeTeams.ts#L61) | [`supabase/migrations/20261124230000_tournament_solo_teams.sql:110`](../supabase/migrations/20261124230000_tournament_solo_teams.sql#L110) |
| `program_free_agent_counts` | [`hooks/useFreeAgents.ts:25`](../hooks/useFreeAgents.ts#L25) | [`supabase/migrations/20261115120000_program_free_agents.sql:115`](../supabase/migrations/20261115120000_program_free_agents.sql#L115) |
| `redeem_ad_free` | [`hooks/useAdFree.ts:43`](../hooks/useAdFree.ts#L43) | [`supabase/migrations/20261028170200_ad_free_redeem.sql:64`](../supabase/migrations/20261028170200_ad_free_redeem.sql#L64) |
| `release_bring_item` | [`hooks/event/useEventBringList.ts:67`](../hooks/event/useEventBringList.ts#L67) | [`supabase/migrations/20261112190000_event_bring_items.sql:277`](../supabase/migrations/20261112190000_event_bring_items.sql#L277) |
| `remove_friend` | [`hooks/useFriends.ts:73`](../hooks/useFriends.ts#L73) | [`supabase/migrations/20261028203837_friends.sql:294`](../supabase/migrations/20261028203837_friends.sql#L294) |
| `replace_tournament_schedule` | [`hooks/tournament/api.ts:394`](../hooks/tournament/api.ts#L394) | [`supabase/migrations/20261025120000_tournament_rpcs.sql:100`](../supabase/migrations/20261025120000_tournament_rpcs.sql#L100) |
| `report_user` | [`hooks/useReportUser.ts:13`](../hooks/useReportUser.ts#L13) | [`supabase/migrations/20261113010000_user_reports.sql:51`](../supabase/migrations/20261113010000_user_reports.sql#L51) |
| `respond_friend_request` | [`hooks/useFriends.ts:72`](../hooks/useFriends.ts#L72) | [`supabase/migrations/20261028203837_friends.sql:216`](../supabase/migrations/20261028203837_friends.sql#L216) |
| `save_court_queue` | [`hooks/event/useCourtQueue.ts:76`](../hooks/event/useCourtQueue.ts#L76) | [`supabase/migrations/20261120090000_event_court_queues.sql:40`](../supabase/migrations/20261120090000_event_court_queues.sql#L40) |
| `save_event` | [`hooks/host/useSaveEvent.ts:31`](../hooks/host/useSaveEvent.ts#L31) | [`supabase/migrations/20261113200000_save_event.sql:7`](../supabase/migrations/20261113200000_save_event.sql#L7) |
| `save_event_bring_items` | [`hooks/host/useHostBringList.ts:48`](../hooks/host/useHostBringList.ts#L48) | [`supabase/migrations/20261112190000_event_bring_items.sql:112`](../supabase/migrations/20261112190000_event_bring_items.sql#L112) |
| `save_tournament` | [`hooks/tournament/useSaveTournament.ts:16`](../hooks/tournament/useSaveTournament.ts#L16) | [`supabase/migrations/20261118200000_save_tournament.sql:13`](../supabase/migrations/20261118200000_save_tournament.sql#L13)<br>[`supabase/migrations/20261124230000_tournament_solo_teams.down.sql:4`](../supabase/migrations/20261124230000_tournament_solo_teams.down.sql#L4)<br>[`supabase/migrations/20261124230000_tournament_solo_teams.sql:25`](../supabase/migrations/20261124230000_tournament_solo_teams.sql#L25)<br>[`supabase/migrations/20261126020000_tournament_phase_rules.down.sql:2`](../supabase/migrations/20261126020000_tournament_phase_rules.down.sql#L2)<br>[`supabase/migrations/20261126020000_tournament_phase_rules.sql:59`](../supabase/migrations/20261126020000_tournament_phase_rules.sql#L59)<br>[`supabase/migrations/20261126040000_tournament_hosting.down.sql:32`](../supabase/migrations/20261126040000_tournament_hosting.down.sql#L32)<br>+1 more files |
| `search_feed` | [`hooks/useSearch.ts:25`](../hooks/useSearch.ts#L25) | [`supabase/migrations/20261113150000_search_feed.sql:40`](../supabase/migrations/20261113150000_search_feed.sql#L40) |
| `search_members` | [`lib/memberSearch.ts:19`](../lib/memberSearch.ts#L19) | [`supabase/migrations/20261028140000_rate_limits.sql:101`](../supabase/migrations/20261028140000_rate_limits.sql#L101) |
| `send_friend_request` | [`hooks/useFriends.ts:70`](../hooks/useFriends.ts#L70) | [`supabase/migrations/20261028203837_friends.sql:144`](../supabase/migrations/20261028203837_friends.sql#L144) |
| `set_best_friend` | [`hooks/useFriends.ts:74`](../hooks/useFriends.ts#L74) | [`supabase/migrations/20261028203837_friends.sql:318`](../supabase/migrations/20261028203837_friends.sql#L318) |
| `set_club_game_alerts` | [`hooks/club/useClubMembership.ts:69`](../hooks/club/useClubMembership.ts#L69) | [`supabase/migrations/20261113120000_new_game_alerts.sql:48`](../supabase/migrations/20261113120000_new_game_alerts.sql#L48) |
| `set_no_show` | [`hooks/event/useEventAttendance.ts:305`](../hooks/event/useEventAttendance.ts#L305) | [`supabase/migrations/20261104190000_event_no_show.sql:60`](../supabase/migrations/20261104190000_event_no_show.sql#L60) |
| `update_tournament` | [`hooks/tournament/useSaveTournament.ts:35`](../hooks/tournament/useSaveTournament.ts#L35) | [`supabase/migrations/20261126040000_tournament_hosting.sql:217`](../supabase/migrations/20261126040000_tournament_hosting.sql#L217) |
| `vote_club_poll` | [`hooks/useClubPollActions.ts:46`](../hooks/useClubPollActions.ts#L46) | [`supabase/migrations/20261113180000_club_polls.sql:174`](../supabase/migrations/20261113180000_club_polls.sql#L174) |

### Other Supabase surfaces

<details>
<summary>Auth, Realtime, Storage, and Edge Function call sites</summary>

| Surface | Name | Call sites |
|---|---|---|
| Auth | `exchangeCodeForSession` | [`lib/socialAuth.ts:24`](../lib/socialAuth.ts#L24) |
| Auth | `getSession` | [`app/(auth)/reset-password.tsx:48`](../app/%28auth%29/reset-password.tsx#L48)<br>[`contexts/session.tsx:35`](../contexts/session.tsx#L35)<br>[`lib/sessionUser.ts:10`](../lib/sessionUser.ts#L10) |
| Auth | `getUser` | [`contexts/session.tsx:15`](../contexts/session.tsx#L15)<br>[`lib/sessionUser.ts:6`](../lib/sessionUser.ts#L6) |
| Auth | `onAuthStateChange` | [`app/(auth)/reset-password.tsx:44`](../app/%28auth%29/reset-password.tsx#L44)<br>[`contexts/session.tsx:40`](../contexts/session.tsx#L40) |
| Auth | `resetPasswordForEmail` | [`lib/passwordReset.ts:15`](../lib/passwordReset.ts#L15) |
| Auth | `setSession` | [`lib/socialAuth.ts:27`](../lib/socialAuth.ts#L27)<br>[`lib/usernameAuth.ts:27`](../lib/usernameAuth.ts#L27)<br>[`supabase/functions/login-with-username/handler.ts:19`](../supabase/functions/login-with-username/handler.ts#L19) |
| Auth | `signInWithIdToken` | [`lib/socialAuth.ts:78`](../lib/socialAuth.ts#L78) |
| Auth | `signInWithOAuth` | [`lib/socialAuth.ts:38`](../lib/socialAuth.ts#L38) |
| Auth | `signInWithOtp` | [`lib/socialAuth.ts:89`](../lib/socialAuth.ts#L89) |
| Auth | `signInWithPassword` | [`app/(auth)/login.tsx:87`](../app/%28auth%29/login.tsx#L87)<br>[`hooks/useAccountDeletion.ts:70`](../hooks/useAccountDeletion.ts#L70) |
| Auth | `signOut` | [`app/(app)/(tabs)/settings/account.tsx:53`](../app/%28app%29/%28tabs%29/settings/account.tsx#L53)<br>[`app/(auth)/reset-password.tsx:67`](../app/%28auth%29/reset-password.tsx#L67)<br>[`hooks/useAccountDeletion.ts:63`](../hooks/useAccountDeletion.ts#L63) |
| Auth | `signUp` | [`app/(auth)/register.tsx:76`](../app/%28auth%29/register.tsx#L76) |
| Auth | `startAutoRefresh` | [`lib/supabase.ts:75`](../lib/supabase.ts#L75) |
| Auth | `stopAutoRefresh` | [`lib/supabase.ts:76`](../lib/supabase.ts#L76) |
| Auth | `updateUser` | [`app/(auth)/reset-password.tsx:64`](../app/%28auth%29/reset-password.tsx#L64) |
| Auth | `verifyOtp` | [`lib/socialAuth.ts:97`](../lib/socialAuth.ts#L97) |
| Realtime table | `chat_silences` | [`utils/chatUtils.ts:99`](../utils/chatUtils.ts#L99) |
| Realtime table | `conversation_members` | [`utils/chatUtils.ts:94`](../utils/chatUtils.ts#L94) |
| Realtime table | `event_court_queues` | [`hooks/event/useCourtQueue.ts:61`](../hooks/event/useCourtQueue.ts#L61) |
| Realtime table | `message_reactions` | [`utils/chatUtils.ts:78`](../utils/chatUtils.ts#L78) |
| Realtime table | `messages` | [`utils/chatUtils.ts:72`](../utils/chatUtils.ts#L72) |
| Storage bucket | `avatars` | [`components/profile/useAvatarUploader.ts:88`](../components/profile/useAvatarUploader.ts#L88) |
| Storage bucket | `badges` | [`supabase/functions/generate-badge-art/index.ts:119`](../supabase/functions/generate-badge-art/index.ts#L119) |
| Storage bucket | `chat-images` | [`hooks/useChatImageUrl.ts:27`](../hooks/useChatImageUrl.ts#L27)<br>[`hooks/useMessages.ts:470`](../hooks/useMessages.ts#L470) |
| Storage bucket | `club-avatars` | [`hooks/club/useClubMedia.ts:15`](../hooks/club/useClubMedia.ts#L15) |
| Edge Function | `places-proxy` | [`components/LocationPickerField.tsx:70`](../components/LocationPickerField.tsx#L70) |
| Edge Function | `send-feedback-email` | [`lib/feedback.ts:15`](../lib/feedback.ts#L15) |

</details>

### Shared model index

| Section in `types/index.ts` | Exported types |
|---|---|
| Database Row Types | [`AppDatabase`](../types/index.ts#L18), [`RpcReturns`](../types/index.ts#L23), [`VolleyballPosition`](../types/index.ts#L32), [`VolleyballSkillLevel`](../types/index.ts#L41), [`ProfileBorder`](../types/index.ts#L67), [`Profile`](../types/index.ts#L76), [`NotificationType`](../types/index.ts#L121), [`NotificationPrefType`](../types/index.ts#L124), [`NotificationPrefs`](../types/index.ts#L127), [`NotificationData`](../types/index.ts#L133), [`NotificationItem`](../types/index.ts#L153), [`PushData`](../types/index.ts#L156), [`WebPushState`](../types/index.ts#L165), [`WebPushEnv`](../types/index.ts#L168), [`Notification`](../types/index.ts#L185), [`Event`](../types/index.ts#L205) |
| Share links and previews (#130) | [`EventPreviewRow`](../types/index.ts#L214), [`EventPreviewState`](../types/index.ts#L218), [`EventPreviewMeta`](../types/index.ts#L221), [`Surface`](../types/index.ts#L232), [`CheerType`](../types/index.ts#L235), [`Cheer`](../types/index.ts#L249), [`EventAttendee`](../types/index.ts#L268), [`NoShowColumns`](../types/index.ts#L283), [`SetNoShowArgs`](../types/index.ts#L290), [`NoShowWindow`](../types/index.ts#L293), [`EventAttendeeWithProfile`](../types/index.ts#L301), [`EventAttendeeCountEmbed`](../types/index.ts#L306), [`EventComment`](../types/index.ts#L314), [`MentionUser`](../types/index.ts#L317), [`EventCommentWithAuthor`](../types/index.ts#L324), [`EventEditSource`](../types/index.ts#L329), [`CommentPage`](../types/index.ts#L339), [`EventCommentsPage`](../types/index.ts#L350), [`EventGuest`](../types/index.ts#L356), [`EventGuestPublicRow`](../types/index.ts#L365), [`EventCohost`](../types/index.ts#L371), [`EventCohostWithProfile`](../types/index.ts#L374), [`FeedbackSubmission`](../types/index.ts#L382), [`FeedbackKind`](../types/index.ts#L387), [`FeedbackPriority`](../types/index.ts#L388) |
| Query Response Types | [`EventWithDetails`](../types/index.ts#L402), [`FeedSnapshot`](../types/index.ts#L435), [`QuerySnapshot`](../types/index.ts#L443), [`SessionConfirmation`](../types/index.ts#L451), [`ExternalSession`](../types/index.ts#L454), [`SearchScope`](../types/index.ts#L461), [`SearchHost`](../types/index.ts#L464), [`SearchClub`](../types/index.ts#L467), [`SearchFeedResult`](../types/index.ts#L470), [`SearchHostRowProps`](../types/index.ts#L472), [`SearchClubRowProps`](../types/index.ts#L473), [`SearchResults`](../types/index.ts#L476), [`ProgramDivision`](../types/index.ts#L479), [`ExternalProgram`](../types/index.ts#L482), [`ExternalProgramCardProps`](../types/index.ts#L496), [`SheetTeamsViewProps`](../types/index.ts#L509), [`SheetScoringPanelProps`](../types/index.ts#L512), [`LiveScoresLinkProps`](../types/index.ts#L523), [`ProgramHostChipsProps`](../types/index.ts#L526), [`ProgramSectionProps`](../types/index.ts#L534), [`ProgramsForRegion`](../types/index.ts#L547) |
| Form Types | [`HostRecurrence`](../types/index.ts#L561), [`HostFormParams`](../types/index.ts#L570), [`CreateEventForm`](../types/index.ts#L578), [`Tag`](../types/index.ts#L602), [`UserEventTemplate`](../types/index.ts#L611) |
| Club Types | [`MembershipType`](../types/index.ts#L621), [`MajorCity`](../types/index.ts#L626), [`GameAlertSurface`](../types/index.ts#L630), [`GameAlertTime`](../types/index.ts#L631), [`GameAlertPrefs`](../types/index.ts#L634), [`GameAlertFilterKey`](../types/index.ts#L643), [`UserSettings`](../types/index.ts#L645), [`HiddenFeedKind`](../types/index.ts#L659), [`HiddenFeedEntry`](../types/index.ts#L667), [`HideFeedOption`](../types/index.ts#L675), [`FeedItemShellProps`](../types/index.ts#L681), [`HiddenCountRowProps`](../types/index.ts#L692), [`HideFeedSheetProps`](../types/index.ts#L699), [`HiddenFeedControls`](../types/index.ts#L709), [`UsernameLoginSession`](../types/index.ts#L718), [`ReminderLeadMinutes`](../types/index.ts#L727), [`NotificationSettingRowProps`](../types/index.ts#L730), [`ReminderCopy`](../types/index.ts#L744), [`BannerDef`](../types/index.ts#L751), [`BannerAction`](../types/index.ts#L764) |
| Ads (constants/ads.ts, hooks/useFeedAds.ts, utils/feedAds.ts) | [`AdBanner`](../types/index.ts#L769), [`FeedAds`](../types/index.ts#L772), [`FeedAdPlacement`](../types/index.ts#L778), [`AdFreeStatus`](../types/index.ts#L783), [`AdFreeRedeemResult`](../types/index.ts#L791) |
| Tours (constants/tours.ts, contexts/tour.tsx) | [`TourId`](../types/index.ts#L798), [`TourPlacement`](../types/index.ts#L801), [`TourStepDef`](../types/index.ts#L803), [`TourDef`](../types/index.ts#L814), [`TourSource`](../types/index.ts#L820), [`TourShell`](../types/index.ts#L823), [`TourControls`](../types/index.ts#L831), [`TourRect`](../types/index.ts#L838), [`TourSize`](../types/index.ts#L840), [`TourInsets`](../types/index.ts#L842), [`TourCardPosition`](../types/index.ts#L845), [`TourMeasurable`](../types/index.ts#L848), [`Club`](../types/index.ts#L857), [`ClubMember`](../types/index.ts#L863), [`ClubWithDetails`](../types/index.ts#L869), [`ClubPost`](../types/index.ts#L879), [`ClubPostLike`](../types/index.ts#L884), [`ClubPostComment`](../types/index.ts#L889), [`ClubPostCommentWithAuthor`](../types/index.ts#L892), [`ClubPostWithFeed`](../types/index.ts#L897), [`ClubPollKind`](../types/index.ts#L906), [`ClubPollOption`](../types/index.ts#L909), [`ClubPoll`](../types/index.ts#L918), [`ClubPollOptionTally`](../types/index.ts#L927), [`ClubPollTally`](../types/index.ts#L930), [`ClubPollDraftOption`](../types/index.ts#L933), [`PollBlockProps`](../types/index.ts#L935), [`PollComposerProps`](../types/index.ts#L946) |
| Derived / Computed Types | [`AttendanceStatus`](../types/index.ts#L961), [`TeamAssignment`](../types/index.ts#L976), [`MyEventStatus`](../types/index.ts#L982), [`MyUpcomingEvent`](../types/index.ts#L985) |
| Events Feed Types | [`FeedFilter`](../types/index.ts#L997), [`FeedFilterChip`](../types/index.ts#L999), [`FeedDaySection`](../types/index.ts#L1001), [`FeedCardContext`](../types/index.ts#L1003), [`EventsFeedDesktopProps`](../types/index.ts#L1044), [`EventsFeedMobileProps`](../types/index.ts#L1058), [`FeedHiding`](../types/index.ts#L1081), [`FeedSectionOptions`](../types/index.ts#L1096), [`SurfaceFilter`](../types/index.ts#L1108), [`SurfaceFilterProps`](../types/index.ts#L1110), [`FeedRsvpAction`](../types/index.ts#L1119), [`FeedRsvpVars`](../types/index.ts#L1121), [`FeedRsvpResult`](../types/index.ts#L1124), [`EventsHeaderProps`](../types/index.ts#L1126), [`FilterChipsProps`](../types/index.ts#L1133), [`FeedEmptyProps`](../types/index.ts#L1143), [`NextUpCardProps`](../types/index.ts#L1153) |
| Chat Types | [`ConversationType`](../types/index.ts#L1160), [`Message`](../types/index.ts#L1163), [`MessageReaction`](../types/index.ts#L1165), [`ConversationRow`](../types/index.ts#L1168), [`ChatSilence`](../types/index.ts#L1198), [`ChatSilenceWithProfile`](../types/index.ts#L1201), [`ProfileBrief`](../types/index.ts#L1212), [`MessageWithDetails`](../types/index.ts#L1214), [`ChatMessageListProps`](../types/index.ts#L1227) |
| Friends (#15) | [`Friend`](../types/index.ts#L1244), [`FriendRequest`](../types/index.ts#L1249), [`FriendsData`](../types/index.ts#L1254), [`FriendStatus`](../types/index.ts#L1261), [`FriendButtonProps`](../types/index.ts#L1264), [`FriendManageSheetProps`](../types/index.ts#L1273), [`OutsideSessionSheetProps`](../types/index.ts#L1285), [`FriendRowProps`](../types/index.ts#L1299), [`FriendsGoingLineProps`](../types/index.ts#L1313), [`FriendGoing`](../types/index.ts#L1321) |
| Badge Types | [`CardBgType`](../types/index.ts#L1325), [`BadgeType`](../types/index.ts#L1327), [`UserBadge`](../types/index.ts#L1348), [`BadgeArt`](../types/index.ts#L1354), [`BadgeArtMap`](../types/index.ts#L1357) |
| Tournament Types | [`TournamentStatus`](../types/index.ts#L1361), [`TournamentFormat`](../types/index.ts#L1362), [`TournamentBracketType`](../types/index.ts#L1363), [`TournamentStage`](../types/index.ts#L1364), [`TournamentTeamStatus`](../types/index.ts#L1365), [`TournamentMatchStatus`](../types/index.ts#L1366), [`Tournament`](../types/index.ts#L1368), [`TournamentTeamMode`](../types/index.ts#L1377), [`MakeTeamsData`](../types/index.ts#L1380), [`SoloTeamDraft`](../types/index.ts#L1386), [`TournamentRules`](../types/index.ts#L1389), [`TournamentTeam`](../types/index.ts#L1391), [`TournamentTeamMember`](../types/index.ts#L1393), [`TournamentPool`](../types/index.ts#L1395), [`TournamentMatch`](../types/index.ts#L1397), [`TournamentSet`](../types/index.ts#L1402), [`TournamentDraft`](../types/index.ts#L1405), [`TournamentPhase`](../types/index.ts#L1449), [`PhaseScoring`](../types/index.ts#L1452), [`TournamentPhaseRules`](../types/index.ts#L1462), [`TournamentSaveStatus`](../types/index.ts#L1468), [`TournamentWizardProps`](../types/index.ts#L1473), [`UpdateTournamentInput`](../types/index.ts#L1475), [`SaveTournamentInput`](../types/index.ts#L1477), [`TournamentFormatOption`](../types/index.ts#L1480), [`TournamentClubOption`](../types/index.ts#L1483), [`TournamentPlayerOption`](../types/index.ts#L1489), [`TournamentEditState`](../types/index.ts#L1492), [`WizardStepIndicatorProps`](../types/index.ts#L1500), [`WizardSectionLabelProps`](../types/index.ts#L1501), [`WizardFieldProps`](../types/index.ts#L1502), [`WizardTextBoxProps`](../types/index.ts#L1503), [`WizardStepperProps`](../types/index.ts#L1511), [`WizardToggleProps`](../types/index.ts#L1512), [`WizardPreviewRowProps`](../types/index.ts#L1513), [`TournamentStepProps`](../types/index.ts#L1516), [`TournamentBasicsStepProps`](../types/index.ts#L1521), [`TournamentPreviewStepProps`](../types/index.ts#L1528) |
| Tournament Discussion | [`TournamentComment`](../types/index.ts#L1540), [`TournamentCommentWithAuthor`](../types/index.ts#L1542), [`TournamentCommentsPage`](../types/index.ts#L1548) |
| Tournament Team Management | [`TournamentTeamInvitationStatus`](../types/index.ts#L1552), [`TournamentTeamInvitation`](../types/index.ts#L1553), [`TournamentJoinRequestStatus`](../types/index.ts#L1555), [`TournamentTeamJoinRequest`](../types/index.ts#L1556) |
| Tournament Prizes | [`TournamentPrize`](../types/index.ts#L1560) |
| Tournament Team with roster | [`TournamentTeamWithRoster`](../types/index.ts#L1564) |
| Google Places prediction | [`GooglePlacePrediction`](../types/index.ts#L1578), [`AppConfigRow`](../types/index.ts#L1590), [`UpdateRequirement`](../types/index.ts#L1596) |
| Session | [`SessionState`](../types/index.ts#L1606) |
| UI primitives (components/ui) | [`IoniconName`](../types/index.ts#L1616), [`SpinnerProps`](../types/index.ts#L1619), [`ScreenStateProps`](../types/index.ts#L1624), [`EmptyStateProps`](../types/index.ts#L1642), [`ChipVariant`](../types/index.ts#L1651), [`ChipProps`](../types/index.ts#L1653), [`IconButtonProps`](../types/index.ts#L1666), [`ScreenHeaderProps`](../types/index.ts#L1681), [`BackButtonProps`](../types/index.ts#L1703), [`ConfirmDialogProps`](../types/index.ts#L1711), [`ConfirmRequest`](../types/index.ts#L1732), [`CreateMenuState`](../types/index.ts#L1742), [`TabBarProps`](../types/index.ts#L1753), [`DesktopCreateMenuProps`](../types/index.ts#L1766), [`TabsProvidersProps`](../types/index.ts#L1773), [`SidebarProps`](../types/index.ts#L1779), [`BottomSheetProps`](../types/index.ts#L1787), [`ScreenContainerProps`](../types/index.ts#L1804) |
| Profile / club / host (Phase B4) | [`ProfilePatch`](../types/index.ts#L1815), [`ToastState`](../types/index.ts#L1819), [`ClubListItem`](../types/index.ts#L1822), [`ClubDetailData`](../types/index.ts#L1829), [`ClubPostsData`](../types/index.ts#L1837), [`OwnedClubOption`](../types/index.ts#L1844) |
| Schedule generator | [`ScheduleConfig`](../types/index.ts#L1856), [`ScheduleInput`](../types/index.ts#L1870), [`SchedulePool`](../types/index.ts#L1891), [`ScheduleMatch`](../types/index.ts#L1899), [`TimedBracketMatch`](../types/index.ts#L1914), [`GeneratedSchedule`](../types/index.ts#L1916) |
| Screen data | [`TournamentCore`](../types/index.ts#L1926), [`TournamentViewer`](../types/index.ts#L1933), [`JoinRequestRequester`](../types/index.ts#L1935), [`TournamentJoinRequestWithRequester`](../types/index.ts#L1937), [`PendingInvite`](../types/index.ts#L1941), [`MyRegistration`](../types/index.ts#L1944), [`TournamentMatchRow`](../types/index.ts#L1952), [`TournamentConfirm`](../types/index.ts#L1962), [`TournamentInviteCandidate`](../types/index.ts#L1970) |
| Event detail hooks (hooks/event) | [`TeamSource`](../types/index.ts#L1974), [`BalancePlayer`](../types/index.ts#L1977), [`TeamSummary`](../types/index.ts#L1979), [`TeamMode`](../types/index.ts#L1981), [`RandomizeResult`](../types/index.ts#L1983), [`PendingCheer`](../types/index.ts#L1988), [`EventCommentPostVars`](../types/index.ts#L1991), [`RemoveDialogState`](../types/index.ts#L1994), [`RemoveDialogAction`](../types/index.ts#L1995), [`ZoneLayout`](../types/index.ts#L1998), [`LazyChunkBoundaryProps`](../types/index.ts#L2001), [`LazyChunkBoundaryState`](../types/index.ts#L2002), [`LegendBorderProps`](../types/index.ts#L2005), [`EventData`](../types/index.ts#L2009), [`EventAttendanceApi`](../types/index.ts#L2010), [`EventCommentsApi`](../types/index.ts#L2011), [`EventPaymentsApi`](../types/index.ts#L2012), [`EventCheersApi`](../types/index.ts#L2013), [`CohostsApi`](../types/index.ts#L2014), [`EventTeamsApi`](../types/index.ts#L2015), [`TeamDragApi`](../types/index.ts#L2016), [`TournamentActions`](../types/index.ts#L2017), [`JoinAction`](../types/index.ts#L2023), [`JoinActionState`](../types/index.ts#L2033), [`SelfAttendanceAction`](../types/index.ts#L2038), [`LeaveConsequencePart`](../types/index.ts#L2048), [`LeaveConsequence`](../types/index.ts#L2054), [`LeaveEventInfo`](../types/index.ts#L2061), [`LeaveRosterInfo`](../types/index.ts#L2066), [`LeaveViewerInfo`](../types/index.ts#L2069), [`LeaveReason`](../types/index.ts#L2072), [`ToastAction`](../types/index.ts#L2075), [`ToastVariant`](../types/index.ts#L2078), [`ToastMessage`](../types/index.ts#L2081), [`RemoveTarget`](../types/index.ts#L2092), [`EventDialog`](../types/index.ts#L2097), [`JoinIntentApi`](../types/index.ts#L2104), [`LeaveFlowApi`](../types/index.ts#L2106), [`EventRecapApi`](../types/index.ts#L2108), [`RemoveDialogApi`](../types/index.ts#L2110), [`RosterAction`](../types/index.ts#L2113), [`NoShowRowAction`](../types/index.ts#L2125), [`RosterMenu`](../types/index.ts#L2133), [`RosterActionContext`](../types/index.ts#L2136) |
| Profile hooks | [`MyProfile`](../types/index.ts#L2148), [`AvatarUploader`](../types/index.ts#L2169) |
| Chat hooks / utils | [`SenderProfile`](../types/index.ts#L2186), [`ReplySnapshot`](../types/index.ts#L2187), [`MessageRecord`](../types/index.ts#L2190), [`DebouncedCall`](../types/index.ts#L2192), [`PendingSend`](../types/index.ts#L2202), [`ConversationLookupRow`](../types/index.ts#L2210) |
| Shared component contracts | [`EventCardRsvpHandler`](../types/index.ts#L2226), [`RowEventCardRsvpHandler`](../types/index.ts#L2227), [`TeamCardActions`](../types/index.ts#L2230), [`CheerCounts`](../types/index.ts#L2243), [`AnchorRect`](../types/index.ts#L2246), [`AnchorMenuOption`](../types/index.ts#L2248), [`LocationValue`](../types/index.ts#L2256), [`ClubLocationFields`](../types/index.ts#L2269) |
| Badges, previews, tournament tabs | [`BadgeStats`](../types/index.ts#L2273), [`BadgeAwardPlan`](../types/index.ts#L2288), [`EventCardPreviews`](../types/index.ts#L2294), [`EventCardPreviewRow`](../types/index.ts#L2297), [`FeedSpanRows`](../types/index.ts#L2305), [`StoredFeedFilters`](../types/index.ts#L2313), [`TournamentTabName`](../types/index.ts#L2318) |
| Schelagg court availability and session checks (lib/schelagg, utils/courts) | [`HHMM`](../types/index.ts#L2323), [`HHMMRange`](../types/index.ts#L2326), [`MinuteRange`](../types/index.ts#L2329), [`CourtsCourt`](../types/index.ts#L2331), [`CourtsFacility`](../types/index.ts#L2337), [`CourtsVenue`](../types/index.ts#L2346), [`CourtsError`](../types/index.ts#L2363), [`CourtsResponse`](../types/index.ts#L2366), [`CourtsData`](../types/index.ts#L2376), [`AustinNow`](../types/index.ts#L2379), [`CourtLane`](../types/index.ts#L2381), [`FacilityDay`](../types/index.ts#L2390), [`DayOption`](../types/index.ts#L2409), [`SessionCheckStatus`](../types/index.ts#L2411), [`SessionCheckResult`](../types/index.ts#L2414), [`SessionLinkDecision`](../types/index.ts#L2435), [`SessionLinkNotice`](../types/index.ts#L2450), [`CreateMenuSectionKey`](../types/index.ts#L2454) |
| Usage metrics (lib/analytics.ts) | [`AnalyticsEventName`](../types/index.ts#L2458), [`AnalyticsProps`](../types/index.ts#L2461) |
| Legal pages (/terms, /privacy) | [`LegalSpan`](../types/index.ts#L2466), [`LegalBlock`](../types/index.ts#L2469), [`VenmoLinks`](../types/index.ts#L2477) |
| Text size (#43) | [`TextSizeId`](../types/index.ts#L2487), [`TextSizeOption`](../types/index.ts#L2489), [`TextScaleContextValue`](../types/index.ts#L2496) |
| Account deletion (#99) | [`AccountDeletionSuccessor`](../types/index.ts#L2509), [`AccountDeletionPlan`](../types/index.ts#L2515), [`AccountDeletionBlock`](../types/index.ts#L2531), [`WebScrollableRef`](../types/index.ts#L2533) |
| Weather on outdoor games (#165) | [`ForecastHour`](../types/index.ts#L2538), [`Forecast`](../types/index.ts#L2555), [`ForecastWindow`](../types/index.ts#L2562), [`ForecastCell`](../types/index.ts#L2565), [`ForecastTone`](../types/index.ts#L2568), [`ForecastSummary`](../types/index.ts#L2571), [`ForecastCourt`](../types/index.ts#L2586) |
| Public profile, history, cheers summary (#185) | [`UserProfileData`](../types/index.ts#L2591), [`EventHistoryKind`](../types/index.ts#L2600), [`CheersReceived`](../types/index.ts#L2603), [`CheersSummary`](../types/index.ts#L2609), [`RecoveryLink`](../types/index.ts#L2617) |
| Join intent (#229) | [`PendingAction`](../types/index.ts#L2627), [`PendingActionTake`](../types/index.ts#L2630), [`JoinOffer`](../types/index.ts#L2633), [`JoinIntentOutcome`](../types/index.ts#L2636) |
| View state in the URL (utils/urlState, hooks/useUrlParam) | [`UrlCodec`](../types/index.ts#L2641), [`FeedbackFieldErrors`](../types/index.ts#L2647), [`ReportReason`](../types/index.ts#L2650), [`ReportContextKind`](../types/index.ts#L2651), [`ReportStatus`](../types/index.ts#L2652), [`ReportAction`](../types/index.ts#L2653), [`ReportUserInput`](../types/index.ts#L2655), [`AdminReport`](../types/index.ts#L2664), [`ReportSheetTarget`](../types/index.ts#L2683), [`ReportSheetProps`](../types/index.ts#L2686), [`EventSeed`](../types/index.ts#L2702), [`MemberSearchResult`](../types/index.ts#L2714) |
| What to bring (#256) | [`BringClaimer`](../types/index.ts#L2720), [`BringItem`](../types/index.ts#L2730), [`BringItemDraft`](../types/index.ts#L2741), [`BringItemAction`](../types/index.ts#L2751), [`BringViewer`](../types/index.ts#L2760), [`SaveBringItemsArgs`](../types/index.ts#L2768), [`ClaimBringItemArgs`](../types/index.ts#L2772), [`ReleaseBringItemArgs`](../types/index.ts#L2773), [`StartupConfig`](../types/index.ts#L2776), [`MyGameRecap`](../types/index.ts#L2783), [`YourGameCardProps`](../types/index.ts#L2785), [`RecapFooterProps`](../types/index.ts#L2794), [`RecapShareTarget`](../types/index.ts#L2805) |
| Events calendar (components/events/CalendarPagers.tsx, utils/calendarWeeks.ts, #217) | [`MarkedDates`](../types/index.ts#L2809), [`WeekStripContentProps`](../types/index.ts#L2811), [`MonthGridContentProps`](../types/index.ts#L2820), [`WeekPagerProps`](../types/index.ts#L2831), [`CrashMarker`](../types/index.ts#L2845), [`CrashReport`](../types/index.ts#L2848), [`ActiveMention`](../types/index.ts#L2850), [`ChatRoomHeaderProps`](../types/index.ts#L2853), [`ChatComposerBandProps`](../types/index.ts#L2862), [`ChatComposerProps`](../types/index.ts#L2871), [`ImageViewerProps`](../types/index.ts#L2879), [`FeedPrefetchTiming`](../types/index.ts#L2882) |
| Court queue for open play (#333) | [`CourtQueueRule`](../types/index.ts#L2893), [`CourtQueueGame`](../types/index.ts#L2895), [`CourtQueueState`](../types/index.ts#L2897), [`CourtQueueSnapshot`](../types/index.ts#L2906), [`CourtQueuePlace`](../types/index.ts#L2908), [`CourtQueue`](../types/index.ts#L2910), [`CourtQueueTally`](../types/index.ts#L2919), [`DesktopFeedDay`](../types/index.ts#L2922), [`DesktopFeedMonth`](../types/index.ts#L2929), [`ColorScheme`](../types/index.ts#L2933), [`AppearancePref`](../types/index.ts#L2935), [`AppearanceApplied`](../types/index.ts#L2937) |
| Sign in / sign up (Nov 2026 redesign) | [`AuthTab`](../types/index.ts#L2941), [`AuthScreenProps`](../types/index.ts#L2942), [`AuthCtaProps`](../types/index.ts#L2950), [`GoogleButtonProps`](../types/index.ts#L2957), [`VteamMarkProps`](../types/index.ts#L2958) |
| Event page (Party invite layout) | [`EventHeroProps`](../types/index.ts#L2965), [`EventWhenWhereProps`](../types/index.ts#L2970), [`EventWhoIsInProps`](../types/index.ts#L2974), [`EventHostNoteProps`](../types/index.ts#L2983), [`EventFactChipsProps`](../types/index.ts#L2989), [`ShareLinkInput`](../types/index.ts#L2992), [`ProgramSheetProps`](../types/index.ts#L3006) |

### Constrained string values

The codebase uses string-literal unions and `as const` arrays instead of the
TypeScript `enum` keyword.

| Type or field | Values | Source |
|---|---|---|
| `AccountDeletionBlock` | `reauth_required`, `plan_changed` | [`types/index.ts:2531`](../types/index.ts#L2531) |
| `AppearanceApplied` | `unchanged`, `reloading`, `next-launch` | [`types/index.ts:2937`](../types/index.ts#L2937) |
| `AppearancePref` | `system`, `light`, `dark` | [`types/index.ts:2935`](../types/index.ts#L2935) |
| `AuthTab` | `login`, `register` | [`types/index.ts:2941`](../types/index.ts#L2941) |
| `BackButtonProps.variant` | `row`, `pill` | [`types/index.ts:1707`](../types/index.ts#L1707) |
| `BadgeStat` | `events_attended_past`, `events_hosted_past`, `cheers_received_total`, `cheers_given_events`, `spike_cheers`, `serve_cheers`, `block_cheers`, `set_cheers`, `dig_pass_cheers`, `communication_cheers`, `beta_active`, `tournament_hosted`, `profile_complete`, `vex_member` | [`constants/badges.ts:43`](../constants/badges.ts#L43) |
| `BadgeType` | `event_attendee`, `event_host`, `cheers_received`, `cheers_given`, `spike_cheer`, `serve_cheer`, `block_cheer`, `set_cheer`, `dig_pass_cheer`, `communication_cheer`, `beta_tester`, `tournament_director`, `profile_complete`, `vex_spirit` | [`types/index.ts:1327`](../types/index.ts#L1327) |
| `CardBgType` | `ember`, `frost`, `aurora` | [`types/index.ts:1325`](../types/index.ts#L1325) |
| `ChatComposerBandProps.icon` | `return-down-back`, `pencil-outline` | [`types/index.ts:2863`](../types/index.ts#L2863) |
| `CheerType` | `spike`, `block`, `serve`, `dig`, `set`, `pass`, `communication` | [`types/index.ts:235`](../types/index.ts#L235) |
| `ChipProps.role` | `button`, `radio` | [`types/index.ts:1660`](../types/index.ts#L1660) |
| `ChipProps.size` | `default`, `touch` | [`types/index.ts:1662`](../types/index.ts#L1662) |
| `ChipVariant` | `solid`, `tint` | [`types/index.ts:1651`](../types/index.ts#L1651) |
| `ClubPollKind` | `text`, `time` | [`types/index.ts:906`](../types/index.ts#L906) |
| `ColorScheme` | `light`, `dark` | [`types/index.ts:2933`](../types/index.ts#L2933) |
| `ConversationType` | `dm`, `club` | [`types/index.ts:1160`](../types/index.ts#L1160) |
| `CreateMenuSectionKey` | `vteam`, `venue` | [`types/index.ts:2454`](../types/index.ts#L2454) |
| `EventCardRsvpHandler` | `join`, `leave` | [`types/index.ts:2226`](../types/index.ts#L2226) |
| `EventHistoryKind` | `attended`, `hosted-past`, `hosted-upcoming` | [`types/index.ts:2600`](../types/index.ts#L2600) |
| `EventPreviewState` | `upcoming`, `cancelled`, `ended`, `missing` | [`types/index.ts:218`](../types/index.ts#L218) |
| `FeedbackKind` | `feature`, `bug` | [`types/index.ts:387`](../types/index.ts#L387) |
| `FeedbackPriority` | `low`, `medium`, `high` | [`types/index.ts:388`](../types/index.ts#L388) |
| `FeedFilter` | `all`, `open_play`, `tournament` | [`types/index.ts:997`](../types/index.ts#L997) |
| `FeedRsvpAction` | `join`, `leave` | [`types/index.ts:1119`](../types/index.ts#L1119) |
| `ForecastTone` | `neutral`, `rain`, `heat` | [`types/index.ts:2568`](../types/index.ts#L2568) |
| `ForecastWindow` | `show`, `later` | [`types/index.ts:2562`](../types/index.ts#L2562) |
| `FriendsGoingLineProps.tone` | `onDark`, `onCard` | [`types/index.ts:1316`](../types/index.ts#L1316) |
| `FriendStatus` | `none`, `requested`, `incoming`, `friends` | [`types/index.ts:1261`](../types/index.ts#L1261) |
| `GameAlertFilterKey` | `surfaces`, `levels`, `times` | [`types/index.ts:643`](../types/index.ts#L643) |
| `GameAlertSurface` | `indoor`, `sand`, `grass` | [`types/index.ts:630`](../types/index.ts#L630) |
| `GameAlertTime` | `weekday_evening`, `weekday_day`, `weekend` | [`types/index.ts:631`](../types/index.ts#L631) |
| `HiddenFeedKind` | `item`, `venue`, `host`, `type` | [`types/index.ts:659`](../types/index.ts#L659) |
| `JoinAction` | `leave`, `leave-waitlist`, `cancel-request`, `rerequest`, `waitlist`, `request`, `join` | [`types/index.ts:2023`](../types/index.ts#L2023) |
| `JoinIntentOutcome` | `joined`, `not_now`, `skipped`, `expired` | [`types/index.ts:2636`](../types/index.ts#L2636) |
| `JoinOffer` | `join`, `waitlist`, `request` | [`types/index.ts:2633`](../types/index.ts#L2633) |
| `LeaveConsequence.kind` | `waitlist`, `full`, `open`, `approval`, `hostNotified`, `paid`, `points` | [`types/index.ts:2055`](../types/index.ts#L2055) |
| `LeaveReason` | `something_came_up`, `sick`, `injured`, `work` | [`types/index.ts:2072`](../types/index.ts#L2072) |
| `MembershipType` | `open`, `invite` | [`types/index.ts:621`](../types/index.ts#L621) |
| `Message` | `messages`, `mentions` | [`types/index.ts:1163`](../types/index.ts#L1163) |
| `MyEventStatus` | `hosting`, `attending`, `waitlisted`, `requested` | [`types/index.ts:982`](../types/index.ts#L982) |
| `NOTIFICATION_TYPES / NotificationType` | `tournament_team_invite`, `tournament_join_request`, `tournament_join_accepted`, `tournament_join_declined`, `tournament_free_agent_assigned`, `tournament_mention`, `chat_mention`, `report_resolved`, `moderation_warning` | [`types/index.ts:108`](../types/index.ts#L108) |
| `ProfileBorder` | `bronze`, `gold`, `gradient` | [`types/index.ts:67`](../types/index.ts#L67) |
| `RecapShareTarget` | `native`, `web-share`, `download` | [`types/index.ts:2805`](../types/index.ts#L2805) |
| `RecoveryLink` | `recovery`, `expired` | [`types/index.ts:2617`](../types/index.ts#L2617) |
| `RecurrenceCadence` | `weekly`, `biweekly`, `monthly` | [`constants/events.ts:90`](../constants/events.ts#L90) |
| `ReportAction` | `dismiss`, `warn`, `suspend` | [`types/index.ts:2653`](../types/index.ts#L2653) |
| `ReportContextKind` | `profile`, `dm`, `message`, `event_comment`, `club_post` | [`types/index.ts:2651`](../types/index.ts#L2651) |
| `ReportReason` | `harassment`, `hate`, `spam`, `unsafe_play`, `fake_profile`, `other` | [`types/index.ts:2650`](../types/index.ts#L2650) |
| `ReportStatus` | `open`, `dismissed`, `warned`, `suspended` | [`types/index.ts:2652`](../types/index.ts#L2652) |
| `RosterAction.key` | `message`, `message-adder`, `profile`, `no-show`, `remove` | [`types/index.ts:2114`](../types/index.ts#L2114) |
| `ScheduleMatch.stage` | `pool_play`, `bracket`, `round_robin` | [`types/index.ts:1901`](../types/index.ts#L1901) |
| `SearchScope` | `upcoming`, `mine_past` | [`types/index.ts:461`](../types/index.ts#L461) |
| `SelfAttendanceAction` | `join`, `leave`, `joinWaitlist`, `leaveWaitlist`, `requestToJoin`, `cancelRequest`, `rerequest` | [`types/index.ts:2038`](../types/index.ts#L2038) |
| `SessionCheckStatus` | `scheduled`, `canceled`, `changed`, `gone`, `unknown` | [`types/index.ts:2411`](../types/index.ts#L2411) |
| `Surface` | `indoor`, `sand`, `grass` | [`types/index.ts:232`](../types/index.ts#L232) |
| `TeamMode` | `random`, `balanced` | [`types/index.ts:1981`](../types/index.ts#L1981) |
| `TextSizeId` | `small`, `default`, `large`, `xlarge` | [`types/index.ts:2487`](../types/index.ts#L2487) |
| `ToastVariant` | `error`, `warning`, `success`, `info` | [`types/index.ts:2078`](../types/index.ts#L2078) |
| `TourId` | `intro`, `scorekeeper`, `scorekeeperExample` | [`types/index.ts:798`](../types/index.ts#L798) |
| `TournamentBracketType` | `single`, `double` | [`types/index.ts:1363`](../types/index.ts#L1363) |
| `TournamentFormat` | `pool_play`, `bracket`, `pool_bracket`, `round_robin` | [`types/index.ts:1362`](../types/index.ts#L1362) |
| `TournamentJoinRequestStatus` | `pending`, `approved`, `declined` | [`types/index.ts:1555`](../types/index.ts#L1555) |
| `TournamentMatchStatus` | `scheduled`, `in_progress`, `completed`, `forfeit` | [`types/index.ts:1366`](../types/index.ts#L1366) |
| `TournamentPhase` | `bracket`, `losers`, `final` | [`types/index.ts:1449`](../types/index.ts#L1449) |
| `TournamentSaveStatus` | `draft`, `published` | [`types/index.ts:1468`](../types/index.ts#L1468) |
| `TournamentStage` | `pool_play`, `bracket`, `round_robin` | [`types/index.ts:1364`](../types/index.ts#L1364) |
| `TournamentStatus` | `draft`, `published`, `in_progress`, `completed`, `cancelled` | [`types/index.ts:1361`](../types/index.ts#L1361) |
| `TournamentTeamInvitationStatus` | `pending`, `accepted`, `declined` | [`types/index.ts:1552`](../types/index.ts#L1552) |
| `TournamentTeamMode` | `captains`, `solo` | [`types/index.ts:1377`](../types/index.ts#L1377) |
| `TournamentTeamStatus` | `registered`, `waitlisted`, `free_agent`, `disqualified` | [`types/index.ts:1365`](../types/index.ts#L1365) |
| `TourPlacement` | `auto`, `top`, `bottom` | [`types/index.ts:801`](../types/index.ts#L801) |
| `TourSource` | `banner`, `profile_menu`, `first_use`, `help_button`, `other` | [`types/index.ts:820`](../types/index.ts#L820) |
| `VolleyballPosition` | `setter`, `libero`, `outside_hitter`, `defensive_specialist`, `opposite_hitter`, `middle_blocker` | [`types/index.ts:32`](../types/index.ts#L32) |
| `WebPushEnv.permission` | `default`, `granted`, `denied` | [`types/index.ts:175`](../types/index.ts#L175) |
| `WebPushState` | `unsupported`, `needs-install`, `ask`, `on`, `blocked` | [`types/index.ts:165`](../types/index.ts#L165) |
| `WizardTextBoxProps.keyboardType` | `default`, `numeric`, `decimal-pad` | [`types/index.ts:1508`](../types/index.ts#L1508) |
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
