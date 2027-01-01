# vteam: separating UI from business logic (design, Dec 11 2026)

**Goal (Bryan):** changing a frontend component must never change business logic, and changing business logic must never mean editing a component.
**Hard rule (Bryan):** no regression in functionality. Every refactor step is behavior-identical and proven so before it merges.

## Where vteam is today (measured on main, 2504556)

Partly separated already:

- Screens (`app/`) mostly compose hooks and components; navigation is passed into hooks as callbacks (`useDeleteClub(id, onDeleted)`).
- Pure helpers exist (`utils/` 144 files, `lib/` 74), and 315 unit test files cover many of them.
- **Tournaments are already the target shape:** `hooks/tournament/api.ts` holds every Supabase call for the tournament screen (typed, throws on error), and `useTournamentData` / `useTournamentActions` sit on top.

Where it leaks:

| Leak | Count | Example |
| --- | --- | --- |
| Hooks that call Supabase directly (no api module) | 80 of 153 hooks; 119 `from`, 67 `rpc` calls | `useDeleteClub` deletes the club, toasts and invalidates in one function |
| Screens that call Supabase directly | 10 | `host.tsx` inserts templates and links polls; `settings/payments.tsx`, `settings/feedback.tsx` |
| Components that call Supabase directly | 1 | `LocationPickerField` invokes `places-proxy` |
| Components that fetch or mutate their own data | 17 | feature cards and tabs that call data hooks themselves |
| Business rules inside render code | many, small | `OverviewTab`: "creator and 2+ solo sign-ups shows Make teams"; `ExternalProgramCard`: sign-up label from status |

So a UI edit can touch a query, and a rule change can mean editing a card.

## Target: four layers, one direction

```
app/ (screens)          wire it up: pick hooks, pass data + callbacks to components, navigate
   ↓
hooks/<area>/use*.ts    view-model: useQuery/useMutation over the api + rules; returns plain state and actions; toasts
   ↓                ↘
hooks/<area>/api.ts     hooks/<area>/rules.ts
every Supabase call     pure business rules: who can join, prices, statuses, deadlines,
(the only importer       what a viewer may do. No React, no Supabase. Unit-tested.
 of lib/supabase)
components/             presentational: props in, callbacks out. No Supabase, no lib/query,
                        no data hooks, no toasts, no router.
```

- **Components** only render. They get `tournament`, `canMakeTeams`, `onMakeTeams` as props. Restyling or replacing a component can't reach a query or a rule.
- **Rules** (`rules.ts`) are plain functions: `canMakeTeams(tournament, viewer, signups)`, `programSignupLabel(program)`. A rule change is one file and its unit test, with no component edit.
- **api.ts** per area, modeled on `hooks/tournament/api.ts`: explicit columns, throws on `{ error }`, typed results, query keys next to it.
- **View-model hooks** join api + rules into what a screen needs. They keep the existing `lib/query` cache, realtime and optimistic patterns unchanged.
- Shared UI primitives (`components/ui`) are unaffected.

Areas follow CLAUDE.md's map: `event`, `feed`, `club`, `chat`, `profile`, `tournament` (done), `notifications`, `accounts`, `programs`, `settings`.

## No-regression plan

Each refactor PR is a pure move, never mixed with a feature or fix. It must pass all of these before merging:

1. **Pixel-identical UI:** `npm run shots:compare -- --before origin/main --after HEAD --desktop` reports **0 changed screens**. Any changed screen blocks the PR.
2. **Identical network behavior:** `scripts/shots/request-count.mjs` shows the same requests (same tables/RPCs, same count) on the affected screens.
3. **Characterization tests first:** before moving an area, add unit tests that pin today's behavior: each api function's query shape and error handling (mocked client), and each extracted rule's outputs, including edge cases. The move must keep them green unchanged.
4. **Existing gates green:** typecheck, unit, RLS matrix, e2e shards, stability, text-fit, UI consistency, a11y, startup budget. No baseline raised.
5. **Small steps:** one area per PR, smallest first; phone-affecting changes go through TestFlight / the beta site before the public, per the project rule.

## Guard (so it can't drift back)

`__tests__/layers.test.ts`, shrink-only like `textCanGrow` and `noColorLiterals`:

- Only `hooks/**/api.ts`, `lib/supabase.ts`, `lib/realtime.ts` and `contexts/session.tsx` may import `lib/supabase`. Today's offenders start in a list that only shrinks.
- `components/**` may not import `lib/supabase`, `lib/query`, `lib/realtime`, `lib/toast`, `expo-router`, or data hooks.
- `hooks/**/rules.ts` may not import React, react-native or `lib/supabase`.
- A new file breaking a rule fails CI; a file fixed must be removed from the list.

## Order of work (about 12 PRs)

| # | PR | Size | Moves |
| --- | --- | --- | --- |
| 1 | Guard + lists | S | `layers.test.ts` with today's offenders; docs in `docs/agents/layout.md` |
| 2 | Screens off Supabase | S | the 10 screens' calls into `settings`/`host`/`club` api modules |
| 3 | `LocationPickerField` | S | places call into `api.ts`; component gets results via props/hook |
| 4 | Clubs | M | `hooks/club/api.ts` + `rules.ts` |
| 5 | Profile + friends | M | |
| 6 | Notifications | M | |
| 7 | Chat | M | broadcast/realtime stay in `lib/realtime` |
| 8 | Feed | L | biggest read path; extra request-count + startup-budget scrutiny |
| 9 | Event (game page) | L | `usePayToJoin` (332 lines) splits into api + rules first |
| 10 | Programs / Skelly | M | |
| 11 | Components fetching their own data (17) | M | data moves up to the screen, passed as props |
| 12 | Rules out of render code | M | `OverviewTab`, `ExternalProgramCard`, etc. into `rules.ts` |

Each PR: guard list shrinks, 0 changed screens, same requests.

## Decisions (Bryan, Dec 11 2026)

- Toasts stay in the view-model hooks; components stay display-only.
- One refactor PR per day, opened by the daily ideation task (TASK.md section 0) in the order below, until the list is done.

## Progress

The ideation task updates this table when it opens or merges a PR. `next` is the row it works on today.

| # | Status | PR |
| --- | --- | --- |
| 1 | done | #668 |
| 2 | done | #691 |
| 3 | done | #706 |
| 4 | done | #718 |
| 5 | done | #722 |
| 6 | done | #728 |
| 7 | done | #736 |
| 8 | done | #740 |
| 9 | done | #748 |
| 10 | done | #764 |
| 11 | done (part 1 of 2: metrics panels, game alerts, forecast, invite) | #766 |
| 11b | done (part 2 of 3: `ReportSheet`, `PayProductSheet`) | #779 |
| 11c | done (part 3a: `CourtQueueCard`; the game page reads the queue while the People tab is mounted) | #780 |
| 11d | done (part 3b: `PollBlock`, `PollComposerSheet`; the post card votes and navigates, the club screen posts) | #782 |
| 11e | done (part 3c: `PlayedWithCard`; the Friends screen and the game page read and open) | #789 |
| 11f | done (part 3d: `FriendButton`; the screen hands in `useFriendButton`, called once per button, so each row keeps its own pending state: the pattern for the per-row ones below) | #790 |
| 11g | done (part 3e: `PlayerPicker`; the screen hands in `usePlayerPicker`, called where the picker mounts, so friends are still read only when it opens) | #797 |
| 11h | done (part 3f: `ChatGameCard`; the chat screen hands in `useChatGameCard` through `MessageBubble`, called once per message) | #806 |
| 11i | done (part 3g: `ClubRow` in `ClubListParts`; the Clubs tab hands in `useClubRow`, called once per row) | #807 |
| 11j | done (part 3h: `ClubPostCard` and its composer; the club screen hands in `useClubPostCard`, called once per card, and `useClubPostComposer`) | #808 |
| 11k | done (part 3i: `SendGameSheet`; its chunk entry `SendGameSheetChunk` hands in `useSendGameSheet` inside the sheet's own web chunk, the guard's one listed wiring exception) | #810 |
| 12 | in review (part 1: the tournament tabs' rules into `hooks/tournament/rules.ts`, the program card's link into `hooks/programs/rules.ts`) | #811 |
| 12b | next (part 2: the rest of the rules still in render code, one area per PR) | |
