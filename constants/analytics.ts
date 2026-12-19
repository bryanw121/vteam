/**
 * Usage-metric event names (lib/analytics `track`). Rows land in the
 * `app_events` table; names must be short snake_case (the table checks it).
 * Props stay small: ids, a step index, a source.
 */
export const ANALYTICS_EVENTS = {
  /** A one-time banner appeared. props: { banner } */
  bannerShown: 'banner_shown',
  /** Its action link was tapped. props: { banner, action } */
  bannerAction: 'banner_action',
  /** Its close button was tapped. props: { banner } */
  bannerDismissed: 'banner_dismissed',
  /** props: { tour, source } */
  tourStarted: 'tour_started',
  /** A step was shown. props: { tour, step (0-based index), target } */
  tourStepViewed: 'tour_step_viewed',
  /** Done on the last step (or no further step could be shown). props: { tour, step } */
  tourCompleted: 'tour_completed',
  /** Skip / Esc. props: { tour, step, target } (the step it was on) */
  tourSkipped: 'tour_skipped',
  /** A tour step was skipped because its target wasn't on screen (a screen hid it). props: { tour, step, target }. Should never happen; also a Sentry warning. */
  tourStepMissing: 'tour_step_missing',
  /** The leave sheet opened on an event the viewer attends (#171). props: { full, within24h, paid } */
  leaveSheetShown: 'leave_sheet_shown',
  /** "Leave game" tapped. props: { reason } (a LEAVE_REASONS id, or 'none') */
  leaveConfirmed: 'leave_confirmed',
  /** Stay in / Esc / back / scrim. */
  leaveCancelled: 'leave_cancelled',
  /** Player setup (#156) opened after sign-in. */
  playerSetupShown: 'player_setup_shown',
  /** Next on a step. props: { step: 'position' | 'level' | 'city' } */
  playerSetupStepDone: 'player_setup_step_done',
  /** Skip. props: { step } (the step it was on) */
  playerSetupSkipped: 'player_setup_skipped',
  /** Done on the last step. */
  playerSetupCompleted: 'player_setup_completed',
  /** The Events feed's first rows were in hand (#184). props: { ms (since navigation start), source: snapshot | prefetch | fetch, cold } */
  feedFirstPaint: 'feed_first_paint',
  /** A web launch that opened on an event page (a shared link) showed the event (#347). props: { ms (since the page was first shown), preloaded (the page preloaded the screen's code), seeded (the event came inside the page), bot? } */
  eventFirstPaint: 'event_first_paint',
  /** The startup config was read (#216). props: { arm: cdn | direct, source: cdn | direct | fallback, part: version | ads, ms } */
  startupTiming: 'startup_timing',
  /** The web push card rendered (#189). props: { state: unsupported | needs-install | ask | on | blocked } */
  webPushState: 'web_push_state',
  /** Web push turned on for this browser (#189). */
  webPushEnabled: 'web_push_enabled',
  /** The permission prompt was refused or dismissed (#189). props: { permission } */
  webPushBlocked: 'web_push_blocked',
  /** The "Get a reminder?" line under You're going (#189). props: { action: shown | enable | install | dismiss, state } */
  webPushNudge: 'web_push_nudge',
  pushAsk: 'push_ask',
  /** How a push step ended on a phone (Dec 7 2026), once per app run. props: { step: register | state | enable, outcome, reason, platform } */
  pushSetup: 'push_setup',
  /** A guest tapped Join / Join waitlist / Request and was sent to sign up (#229). props: { action } */
  joinIntentSaved: 'join_intent_saved',
  /** Back on the game after signing in. props: { outcome: joined | not_now | skipped | expired, offer? } */
  joinIntentResumed: 'join_intent_resumed',
  /** A session opened: launch, back after 30 min away, or a different account signed in. props: { cold, scheme (light | dark), referrer? (web, cold only: direct | internal | search | link) } */
  sessionStart: 'session_start',
  /** The screen type changed. props: { screen (route pattern, e.g. /event/[id], or a tab's path), from? } */
  screenView: 'screen_view',
  /** Tapped through to a sign-up or booking page run outside vteam (Schelagg data). props: { kind: session | league | tournament | court, org (venue or organizer name, never a URL), from? (sessions: sheet | card) } */
  outsideLinkOpened: 'outside_link_opened',
  /** Opened an outside session's sheet (#348). props: { surface (indoor | sand | grass | none), has_note, source: card | search | link } */
  outsideSessionOpened: 'outside_session_opened',
  /** A place's page opened (#724). props: { region, games, from: session | search | link } */
  placeOpened: 'place_opened',
  /** An outside tournament's or league's sheet opened (#395): {kind, org, source: card | link}. */
  outsideProgramOpened: 'outside_program_opened',
  /** Find a team (#304): put themselves on a program's list. props: { want: partner | team | players } */
  freeAgentListed: 'free_agent_listed',
  /** Find a team: tapped Message on someone's row. props: {} */
  freeAgentMessaged: 'free_agent_messaged',
  /** Opened a Find a team page. props: { signed_in } */
  findATeamOpened: 'find_a_team_opened',
  /** Shared an event. props: { surface: 'event', method: share_sheet | web_share | copy_link } */
  shareTapped: 'share_tapped',
  /** A game sent in vteam chat from the share sheet (Dec 8 2026): {targets, note, new_dms}. */
  gameSent: 'game_sent',
  /** Join tapped on a game card in chat: {status}. */
  chatGameJoined: 'chat_game_joined',
  chatReadAll: 'chat_read_all',
  /** A game card in chat opened its game page: {label}. */
  chatGameOpened: 'chat_game_opened',
  /** Changed the Events feed filters (not the restore on open). props: { filter, surface } */
  feedFilterChanged: 'feed_filter_changed',
  /** A saved Events filter (#557). props: { action: saved | applied | renamed | deleted, notify } */
  savedFeedFilter: 'saved_feed_filter',
  /** Picked the city whose outside games the feed shows (#339). props: { region, how: list | device } */
  feedCityChanged: 'feed_city_changed',
  /** A Scorekeeper match started or finished (device-only, so this is the only record). props: { stage: started | finished, sets (sets played), mode?: simple } */
  scorekeeperMatch: 'scorekeeper_match',
  /** A Share button sent or copied a screen's link. props: { screen (tournament, tournaments, leagues, events, profile), how: share | copy, filtered } */
  linkShared: 'link_shared',
  /** A player was reported (#243): { kind, reason }, never ids. */
  reportSent: 'report_sent',
  /** Said they'll bring something to a game (#256). props: { surface (indoor | sand | grass | unknown), required } */
  bringItemClaimed: 'bring_item_claimed',
  /** Opened a new game alert (#170) from the inbox or a push. props: { source: club | host | unknown (pushes don't say), via: inbox | push } */
  gameAlertOpened: 'game_alert_opened',
  /** Changed New game alerts settings (#170). props: { field: clubs | hosts | surfaces | levels | times | club } */
  gameAlertsChanged: 'game_alerts_changed',
  /** "Your game" shown on a finished game the viewer played (#227). */
  recapShown: 'recap_shown',
  /** "You played with" / "Played with recently" listed people (#442). props: { surface: recap | friends, count } */
  playedWithShown: 'played_with_shown',
  /** A friend request was sent (#442). props: { from: profile | recap | friends } */
  friendRequestSent: 'friend_request_sent',
  /** A game recap was shared. props: { target: native | web-share | download } */
  recapShared: 'recap_shared',
  /** An event page was opened from a shared recap link (`?r=1`). */
  recapLinkOpened: 'recap_link_opened',
  /** A search ran from the Search screen (#176): never the text. props: { len, scope, results } */
  searchSubmitted: 'search_submitted',
  /** Let go of something they said they'd bring. props: { surface } */
  bringItemReleased: 'bring_item_released',
  /** A host saved a game's "What to bring" list. props: { items (count), surface } */
  bringListSaved: 'bring_list_saved',
  /** The server answered again after being down (#289). props: { ms (how long), cause: server | network } */
  serverUnreachable: 'server_unreachable',
  /** A render error reached the error screen (#316). props: { screen (pattern, never an id), attempt (1 = first, 2+ = again within 30 s), had_snapshot, error (name: first message line, ids/emails/numbers removed, crashErrorLabel) } */
  appCrash: 'app_crash',
  /** The tab reloaded into a newer web build instead of crashing (#359). props: { how: chunk (a screen's code was gone) | resume (back after 10+ min hidden), screen (pattern) } */
  appUpdatedInTab: 'app_updated_in_tab',
  /** A screen's code couldn't load and the host didn't answer (offline) (#359). props: { cause: network, screen (pattern) } */
  screenLoadFailed: 'screen_load_failed',
  /** A host started the court queue (#333). props: { courts, rule (stay_N | stay_always | both_off), teams } */
  courtQueueStarted: 'court_queue_started',
  /** A game result was tapped (#333). props: { courts } (never which teams) */
  courtQueueResult: 'court_queue_result',
  /** The host ended the court queue (#333). props: { games } */
  courtQueueEnded: 'court_queue_ended',
  /** Settings → Display → Appearance. props: { to (system | light | dark), applied (unchanged | reloading | next-launch) } */
  appearanceChanged: 'appearance_changed',
  /** Native, Match device: the phone switched light/dark and the app restarted in it. props: { to } */
  appearanceFollowed: 'appearance_followed',
  /** Pay to join (#448): the viewer joined a game paid on Squarespace and their 10-minute hold began. */
  payHoldStarted: 'pay_hold_started',
  /** They opened the store's product page. props: { team } */
  payCheckoutOpened: 'pay_checkout_opened',
  /** Team pass (Dec 5 2026): the pass picker opened. */
  payPassPickerShown: 'pay_pass_picker_shown',
  /** They held a Team pass's spots. props: { spots, named } */
  payTeamHeld: 'pay_team_held',
  /** They named or cleared a teammate spot. props: { cleared } */
  payTeamSpotNamed: 'pay_team_spot_named',
  /** A +1 who's on VTeam was added (Dec 5 2026). props: { status } */
  plusOnePlayerAdded: 'plus_one_player_added',
  /** A team spot was filled with a VTeam player. */
  payTeamSpotPlayer: 'pay_team_spot_player',
  /** The pass holder turned an empty team spot into an open play credit. */
  payTeamSpotCredited: 'pay_team_spot_credited',
  /** A club owner saved club colors (Dec 5 2026). props: { colors, layout } */
  clubColorsSaved: 'club_colors_saved',
  /** Their hold was marked paid while the screen was open. */
  payHoldPaid: 'pay_hold_paid',
  /** Their hold ran out and the spot went. */
  payHoldReleased: 'pay_hold_released',
  /** They entered a different email they paid with. */
  payAltEmailSet: 'pay_alt_email_set',
  /** A 5- or 1-minute banner showed. props: { minutes } */
  payReminderShown: 'pay_reminder_shown',
  /** Refund credit (#454): they joined a paid game with credit. */
  payCreditUsed: 'pay_credit_used',
  /** They left a paid game. props: { choice: credit | refund | none } */
  payLeft: 'pay_left',
  /** A host answered a refund request. props: { action: refunded | credited | declined } */
  payRefundResolved: 'pay_refund_resolved',
} as const

/**
 * Events the app sends by itself (on open, in the background, when a screen shows), so they say
 * nothing about whether someone used vteam. Admin metrics count a guest as a person only if they
 * stayed a minute or sent an event outside this list (Dec 6 2026: page loads alone made monthly
 * active 108 with ~36 real people). Keep equal to `metrics_passive_events()` in the newest
 * migration that defines it (`__tests__/metricsPassiveEvents.test.ts`). A new event that fires
 * without a tap goes here.
 */
export const PASSIVE_EVENTS: readonly string[] = [
  ANALYTICS_EVENTS.appCrash,
  ANALYTICS_EVENTS.appUpdatedInTab,
  ANALYTICS_EVENTS.appearanceFollowed,
  ANALYTICS_EVENTS.bannerShown,
  ANALYTICS_EVENTS.eventFirstPaint,
  ANALYTICS_EVENTS.feedFirstPaint,
  ANALYTICS_EVENTS.payHoldPaid,
  ANALYTICS_EVENTS.payHoldReleased,
  ANALYTICS_EVENTS.payReminderShown,
  ANALYTICS_EVENTS.playerSetupShown,
  ANALYTICS_EVENTS.pushSetup,
  ANALYTICS_EVENTS.recapShown,
  ANALYTICS_EVENTS.screenLoadFailed,
  ANALYTICS_EVENTS.screenView,
  ANALYTICS_EVENTS.serverUnreachable,
  ANALYTICS_EVENTS.sessionStart,
  ANALYTICS_EVENTS.startupTiming,
  ANALYTICS_EVENTS.tourStarted,
  ANALYTICS_EVENTS.tourStepMissing,
  ANALYTICS_EVENTS.tourStepViewed,
  ANALYTICS_EVENTS.webPushState,
]
