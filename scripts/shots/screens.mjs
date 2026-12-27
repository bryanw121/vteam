/**
 * The screens the shot tool knows how to capture.
 *
 *   name: {
 *     route,       path to open (fixture ids from fixtures/index.mjs)
 *     signedIn,    capture with the fake session (default true)
 *     ready,       text that must be on screen before the shot; a miss fails capture, axe and the UI check (#421),
 *                  since they would judge some other state. Pick text the screen's own state shows, not an input's value
 *     readyTestId, or a testID that must be visible (when no text is specific to the state)
 *     actions,     steps after load: { tap: testID, text? } (text: fallback when an older ref lacks the testID)
 *                  | { click: text } | { scroll: px } | { wait: ms }
 *     fullPage,    capture the whole scroll height instead of the viewport
 *     sources,     globs of source files that change this screen (affected.mjs)
 *     form,        a form: its field labels must look like FormField's (the UI check's form-label rule, #708)
 *   }
 *
 * Add a screen when you add a route; keep `sources` to the files specific to it.
 * Shared files (components/ui, theme, layouts) map to DEFAULT_SCREENS instead.
 */
import { IDS } from './fixtures/index.mjs'
import { P } from './fixtures/people.mjs'

const E = IDS.event
/** A join a guest saved a minute before the capture's "now" (#229). */
const joinIntent = opts => JSON.stringify({
  kind: 'join', eventId: IDS.event.nextWeekIndoor, title: 'Indoor Open Gym', startsAt: '2026-11-18T19:30:00', spotsLeft: 11,
  at: new Date(opts.now).getTime() - 60_000,
})
const T = IDS.tournament

const EVENT_DETAIL = [
  'app/(app)/event/**', 'components/event/**', 'hooks/event/**', 'components/EventCommentRow.tsx', 'components/DiscussionComposer.tsx',
  'components/VenmoPayButton.tsx', 'components/LinkedText.tsx',
  'hooks/useForecast.ts', 'utils/forecast.ts', 'constants/weather.ts', 'scripts/shots/fixtures/forecast.mjs',
]
const PLACE = ['app/(app)/place/**', 'components/place/**', 'hooks/place/**', 'utils/place.ts', 'utils/placeSlug.ts', 'components/ExternalSessionCard.tsx', 'components/ExternalProgramCard.tsx']
const TOURNAMENT_WIZARD = ['app/(app)/tournament/create.tsx', 'app/(app)/tournament/edit/[id].tsx', 'components/tournament/create/**', 'components/host/{WhenPickers*,hostStyles.ts}', 'constants/tournamentFormErrors.ts', 'hooks/tournament/useTournamentDraft.ts', 'hooks/tournament/useTournamentEdit.ts', 'utils/tournamentDraft.ts']
// The tournament form's Next, `n` times: each step is a screen of its own (#605).
const wizardSteps = n => Array.from({ length: n }, () => [{ tap: 'tournament-wizard-continue', text: 'Next', phone: true }, { wait: 200 }]).flat()
const TOURNAMENT_DETAIL = ['app/(app)/tournament/[id].tsx', 'components/tournament/**', 'hooks/tournament/**', 'lib/tournament*.ts', 'constants/tournamentCopy.ts', 'types/tournament.ts', 'utils/tournamentHero.ts', 'components/event/EventHero.tsx']
// settings/index.tsx only bounces back (settings live under Profile), so it has no screen of its own.
const SETTINGS = ['app/(app)/(tabs)/settings/_layout.tsx', 'app/(app)/(tabs)/settings/index.tsx']
const METRICS = [...SETTINGS, 'app/(app)/(tabs)/settings/metrics/**', 'components/metrics/**', 'hooks/useAdminMetrics.ts', 'hooks/metrics/**', 'utils/metrics.ts', 'types/metrics.ts']

export const SCREENS = {
  // ── Events ──────────────────────────────────────────────────────────────
  'events-feed': {
    route: '/', ready: 'Lunchtime Pepper',
    sources: ['app/(app)/(tabs)/(main)/index.tsx', 'hooks/useFeedDay.ts', 'hooks/useFeedHiding.ts', 'hooks/useEventsNotifications.tsx', 'app/(app)/(tabs)/(main)/_layout.tsx', 'components/events/**', 'components/EventCard.tsx', 'components/ExternalSessionCard.tsx', 'components/ExternalProgramCard.tsx', 'hooks/useExternalPrograms.ts', 'hooks/programs/api.ts',
      'components/MyEventsRail.tsx', 'components/Pager.tsx', 'hooks/feed/**', 'hooks/useMyUpcomingEvents.ts', 'hooks/useTags.ts', 'utils/feed*.ts',
      'utils/monthKeys.ts', 'utils/calendar*.ts', 'constants/events.ts', 'components/RefreshControl*.tsx', 'lib/pullGesture.ts',
      'hooks/useForecast.ts', 'utils/forecast.ts', 'constants/weather.ts', 'scripts/shots/fixtures/forecast.mjs',
      'hooks/useHiddenFeed.ts', 'utils/hiddenFeed.ts', 'hooks/useUserSettings.ts'],
  },
  'events-day-sheet': {
    route: '/', ready: 'Lunchtime Pepper', actions: [{ tap: 'day-pill' }, { wait: 400 }],
    sources: ['components/events/FeedDay.tsx', 'components/events/FeedDaySheet.tsx', 'components/ui/Hatch.tsx', 'utils/feedWindow.ts'],
  },
  // Picking days like Google Flights (Dec 7 2026): a start and an end, the band between, Show N games.
  'events-day-range': {
    route: '/', ready: 'Lunchtime Pepper', actions: [{ tap: 'day-pill' }, { wait: 300 }, { tapDay: { prefix: 'day-sheet-', days: 2 } }, { tapDay: { prefix: 'day-sheet-', days: 5 } }, { wait: 300 }],
    sources: ['components/events/FeedDay.tsx', 'components/events/FeedDaySheet.tsx', 'utils/urlState.ts', 'hooks/useFeedDay.ts'],
  },
  // Club or host filter and saved filters (#557).
  'events-saved-filters': {
    route: '/', ready: 'Eastside sand', actions: [{ tap: 'saved-filter-sf1' }, { wait: 400 }],
    sources: ['components/events/SavedFilters.tsx', 'hooks/useSavedFeedFilters.ts', 'hooks/settings/store.ts', 'hooks/settings/rules.ts', 'utils/savedFeedFilters.ts', 'utils/feedHosts.ts'],
  },
  // How far it is (#709): location allowed at a fixed spot in the fixtures' city, so cards say "6.8 mi"
  // and the Filter sheet shows Distance.
  'events-feed-distance': {
    route: '/', ready: 'Lunchtime Pepper', geolocation: { latitude: 30.2672, longitude: -97.7431 },
    sources: ['utils/distance.ts', 'lib/hereLocation.ts', 'hooks/useHereLocation.ts', 'lib/deviceLocation*.ts', 'components/EventCard.tsx', 'components/ExternalSessionCard.tsx'],
  },
  'events-filter-distance': {
    route: '/?within=10', ready: 'Lunchtime Pepper', geolocation: { latitude: 30.2672, longitude: -97.7431 }, actions: [{ tap: 'feed-filter-button' }, { wait: 400 }],
    sources: ['components/events/FeedFilterSheet.tsx', 'utils/distance.ts', 'utils/feedFilterLabel.ts', 'utils/feedFilters.ts'],
  },
  'events-filter-hosts': {
    route: '/', ready: 'Lunchtime Pepper', actions: [{ tap: 'feed-filter-button' }, { wait: 400 }],
    sources: ['components/events/SavedFilters.tsx', 'components/events/FeedFilterSheet.tsx', 'utils/feedHosts.ts'],
  },
  'events-feed-tournaments': {
    route: '/', ready: 'Lunchtime Pepper', actions: [{ tap: 'feed-filter-button' }, { tap: 'filter-tournament', text: 'Tournament' }, { tap: 'feed-filter-apply' }, { wait: 400 }], fullPage: true,
    sources: ['app/(app)/(tabs)/(main)/index.tsx', 'components/ExternalProgramCard.tsx', 'hooks/useExternalPrograms.ts', 'hooks/programs/api.ts', 'utils/externalPrograms.ts', 'utils/feedItems.ts', 'components/events/LeaguesLink.tsx', 'components/events/AllTournamentsLink.tsx'],
  },
  // Shareable links: each opens straight on the view it names.
  'events-feed-link': {
    // The feed under a link's filters: whatever the month holds, the list itself is the state (#421).
    route: '/?type=tournament&surface=sand', readyTestId: 'events-feed', fullPage: true,
    sources: ['app/(app)/(tabs)/(main)/index.tsx', 'hooks/useUrlParam.ts', 'utils/urlState.ts', 'utils/urlViews.ts', 'components/ShareLinkButton.tsx'],
  },
  // An outside session's sheet from a shared link (#348): note, directions, Also on, sign-up.
  'events-session-sheet': {
    route: `/?session=${IDS.external.sandOpenPlay}`, signedIn: false, ready: 'Also on',
    sources: ['components/events/OutsideSessionSheet.tsx', 'hooks/useOutsideSessionSheet.tsx', 'hooks/useOutsideSession.ts', 'hooks/programs/api.ts', 'hooks/programs/rules.ts', 'utils/outsideSession.ts', 'components/ExternalSessionCard.tsx', 'components/ui/BottomSheet.tsx'],
  },
  // A place's page (#724): its usual week, games by day, leagues; empty; and the sheet's way in.
  place: { route: '/place/houston/northside-volley', ready: 'A usual week', fullPage: true, sources: PLACE },
  'place-guest': { route: '/place/houston/northside-volley', signedIn: false, ready: 'A usual week', sources: PLACE },
  'place-empty': { route: '/place/houston/nowhere-gym', signedIn: false, ready: 'Nothing here right now', sources: PLACE },
  'place-session-sheet': { route: `/?session=${IDS.external.northsideNet}`, signedIn: false, ready: 'more here', sources: ['components/events/OutsideSessionSheet.tsx', 'hooks/place/**', 'utils/place.ts', 'utils/placeSlug.ts'] },
  // An outside tournament's sheet from a shared link (#395): when, where, price and deadline, sign-up, Find a team, Share.
  'tournaments-program-sheet': {
    route: '/tournaments?program=shots-program-4', signedIn: false, ready: 'Sign up with ACES',
    sources: ['components/programs/ProgramSheet.tsx', 'hooks/useProgramSheet.tsx', 'utils/outsideShare.ts', 'components/ExternalProgramCard.tsx', 'components/OutsideShareButton.tsx'],
  },
  'events-feed-guest': {
    route: '/', signedIn: false, ready: 'Lunchtime Pepper',
    sources: ['app/(app)/(tabs)/(main)/index.tsx', 'hooks/useFeedDay.ts', 'hooks/useFeedHiding.ts', 'components/events/**', 'components/EventCard.tsx', 'components/ExternalSessionCard.tsx', 'components/SignInButton.tsx', 'hooks/feed/**', 'utils/feed*.ts'],
  },
  'event-details': { route: `/event/${E.sundaySand}`, ready: 'Butler Park', sources: EVENT_DETAIL },
  // A game the host approves (Request to join): the footer's other wording, judged by the UI check (Dec 3 2026: it was Title Case).
  'event-request': { route: `/event/${E.beginnerClinic}`, readyTestId: 'request-join', sources: EVENT_DETAIL },
  // Pay to join with Squarespace (#448): a held spot (countdown, email to pay with, Pay on Squarespace) and a game not joined yet (price, Join · $12).
  // stillClock (#783): its pay countdown ticks every second, so the clock stops at a fixed moment.
  'event-pay-held': { route: `/event/${E.tuesdayIndoor}`, ready: 'Pay to get in', stillClock: true, sources: [...EVENT_DETAIL, 'utils/payToJoin.ts', 'lib/openCheckout.ts', 'lib/clipboard.ts'] },
  'event-pay-before': { route: `/event/${E.grassTriples}`, ready: "You're in once you pay", sources: [...EVENT_DETAIL, 'utils/payToJoin.ts'] },
  // Game recap (#227): a finished game the viewer played (Your game, Share), and a guest's view of it (the host's next game).
  // pastSand: the viewer attended and wasn't flagged (pastIndoor is the no-show screen's, #421).
  'event-past-recap': { route: `/event/${E.pastSand}`, ready: 'Your game', sources: [...EVENT_DETAIL, 'components/event/RecapFooter.tsx', 'components/event/YourGameCard.tsx', 'hooks/useMyGameRecap.ts', 'hooks/useHostNextGame.ts', 'utils/recap.ts', 'components/profile/PlayedWithCard.tsx', 'hooks/usePlayedWith.ts', 'utils/playedWith.ts', 'hooks/friends/**'] },
  'event-past-guest': { route: `/event/${E.pastIndoor}`, signedIn: false, ready: 'plays again', sources: [...EVENT_DETAIL, 'components/event/RecapFooter.tsx', 'hooks/useHostNextGame.ts'] },
  // No-show flag (#151): what a flagged player sees on Details.
  'event-details-noshow': { route: `/event/${E.pastIndoor}`, ready: 'Marked as a no-show', sources: EVENT_DETAIL },
  'event-people': { route: `/event/${E.sundaySand}`, ready: 'Butler Park', actions: [{ tap: 'event-tab-people', text: 'People' }], sources: [...EVENT_DETAIL, 'components/ProfileAvatar.tsx'] },
  // Host team builder (#149): Balanced mode, then Balance.
  'event-people-balanced': { route: `/event/${E.sundaySand}`, ready: 'Butler Park', actions: [{ tap: 'event-tab-people', text: 'People' }, { tap: 'team-mode-balanced' }, { tap: 'team-shuffle' }, { wait: 300 }], sources: [...EVENT_DETAIL, 'utils/teamMode.ts'] },
  'event-discussion': { route: `/event/${E.sundaySand}`, ready: 'Butler Park', actions: [{ tap: 'event-tab-discussion', text: 'Discussion' }], sources: EVENT_DETAIL },
  'event-cheers': { route: `/event/${E.pastSand}`, ready: 'Butler Park', actions: [{ tap: 'event-tab-cheers', text: 'Cheers' }], sources: [...EVENT_DETAIL, 'components/CheerRadarChart.tsx'] },
  // Bottom of a paid event someone else hosts: price, Venmo button, about.
  'event-paid-bottom': { route: `/event/${E.fridayNight}`, ready: 'Austin Sports Center', actions: [{ scroll: 3000 }], sources: EVENT_DETAIL },
  // Team passes (Dec 5 2026): Join on a game with a Team pass opens Individual | Team pass; a paid team's spots on Details.
  'event-pass-picker': { route: `/event/${E.teamOpen}`, ready: 'Vex Volleyball Gym', actions: [{ tap: 'join-event' }, { wait: 300 }, { tap: 'pass-team' }, { wait: 300 }], sources: [...EVENT_DETAIL, 'components/event/PassPickerSheet.tsx', 'utils/teamPass.ts'] },
  // Running late (#800): `clockAt` opens the page an hour before Indoor Open Gym (the viewer is going)
  // and half an hour before Sand Doubles (the viewer hosts; a player said they're 10 min late).
  'event-running-late': { route: `/event/${E.tuesdayIndoor}`, ready: 'Running late?', clockAt: t => t.at(2, 18, 30), sources: [...EVENT_DETAIL, 'components/event/RunningLateCard.tsx', 'hooks/event/useRunningLate.ts'] },
  'event-people-late': { route: `/event/${E.sundaySand}`, ready: 'Butler Park', clockAt: t => t.at(1, 15, 30), actions: [{ tap: 'event-tab-people', text: 'People' }, { scroll: 800 }, { wait: 300 }], sources: [...EVENT_DETAIL, 'components/event/people/RosterCard.tsx'] },
  'event-team-card': { route: `/event/${E.teamPaid}`, ready: 'Your team', actions: [{ scroll: 900 }, { wait: 300 }], sources: [...EVENT_DETAIL, 'components/event/TeamPassCard.tsx', 'utils/teamPass.ts'] },
  'event-team-spot-sheet': { route: `/event/${E.teamPaid}`, ready: 'Your team', actions: [{ scroll: 900 }, { tap: 'team-spot-3' }, { wait: 400 }], sources: [...EVENT_DETAIL, 'components/event/TeamPassCard.tsx', 'components/event/PlayerPicker.tsx'] },
  // The leave sheet (#171) on a full, paid game that starts tonight: every line, plus the reason chips.
  'event-leave-sheet': { route: `/event/${E.fridayNight}`, ready: 'Austin Sports Center', actions: [{ tap: 'leave-event' }, { wait: 400 }], sources: [...EVENT_DETAIL, 'components/ui/BottomSheet.tsx', 'components/ui/ConfirmDialog.tsx', 'components/ui/Chip.tsx', 'utils/leaveConsequences.ts', 'constants/copy.ts'] },
  'event-guest': { route: `/event/${E.fridayNight}`, signedIn: false, ready: 'Austin Sports Center', sources: EVENT_DETAIL },
  'event-bring-list': { route: `/event/${E.sundaySand}`, ready: 'What to bring', actions: [{ scroll: 700 }, { wait: 300 }], sources: [...EVENT_DETAIL, 'components/event/BringListCard.tsx', 'hooks/event/useEventBringList.ts', 'utils/bringList.ts'] },
  'event-bring-list-guest': { route: `/event/${E.sundaySand}`, signedIn: false, ready: 'What to bring', actions: [{ scroll: 700 }, { wait: 300 }], sources: [...EVENT_DETAIL, 'components/event/BringListCard.tsx', 'utils/bringList.ts'] },
  'host-create-bring': { form: true, route: '/host', ready: 'Where', actions: [{ tap: 'event-surface-sand' }, { tap: 'host-more-options' }, { tap: 'host-bring-open' }, { tap: 'host-bring-suggest-Net + antennas' }, { tap: 'host-bring-suggest-Game balls' }, { tap: 'host-bring-mine' }, { scroll: 900 }, { wait: 300 }], sources: ['app/(app)/host.tsx', 'components/host/MoreOptionsSection.tsx', 'components/host/BringItemsSection.tsx', 'utils/bringList.ts', 'constants/bringItems.ts'] },
  'host-create': { form: true, route: '/host', ready: 'Where', sources: ['app/(app)/host.tsx', 'components/host/**', 'components/DatePickerField*.tsx', 'components/LocationPickerField.tsx', 'components/Input.tsx'] },
  'host-edit': { form: true, route: `/host?edit=${E.sundaySand}`, sources: ['app/(app)/host.tsx', 'components/host/**'] },
  // Pay to join (#448): a game paid on Squarespace opens with its product picked.
  'host-edit-squarespace': { form: true, route: `/host?edit=${E.tuesdayIndoor}`, ready: 'Open gym drop-in', actions: [{ scroll: 700 }, { wait: 300 }], sources: ['app/(app)/host.tsx', 'components/host/**', 'hooks/host/useHostPayLink.ts', 'utils/payProducts.ts'] },
  // Player setup after sign-up (#156): the three steps.
  'welcome-position': { route: '/welcome', ready: 'What do you play?', sources: ['app/(app)/welcome.tsx', 'utils/playerSetup.ts', 'hooks/usePlayerSetupGate.ts'] },
  'welcome-level': { route: '/welcome', ready: 'What do you play?', actions: [{ tap: 'welcome-next' }, { wait: 300 }], sources: ['app/(app)/welcome.tsx', 'constants/copy.ts'] },
  'welcome-city': { route: '/welcome', ready: 'What do you play?', actions: [{ tap: 'welcome-next' }, { tap: 'welcome-next' }, { wait: 300 }], sources: ['app/(app)/welcome.tsx', 'components/MajorCityAutocomplete.tsx'] },
  notifications: { route: '/notifications', ready: 'Running 10 minutes late', sources: ['app/(app)/notifications.tsx', 'hooks/useNotifications.ts', 'hooks/notifications/api.ts', 'hooks/notifications/rules.ts', 'components/NotificationPopup.tsx', 'components/notifications/NotificationRow.tsx', 'constants/notifications.ts'] },

  // ── Clubs ───────────────────────────────────────────────────────────────
  'clubs-list': { route: '/clubs', ready: 'Eastside Sand Social', sources: ['app/(app)/(tabs)/(main)/clubs.tsx', 'components/MajorCityAutocomplete.tsx'] },
  'club-detail': { route: `/club/${IDS.club.eastside}`, ready: 'Eastside Sand Social', sources: ['app/(app)/club/[id].tsx', 'hooks/useClub.ts', 'components/club/Club*.tsx', 'hooks/club/**', 'utils/clubForm.ts', 'components/ClubPostCard.tsx', 'components/EventCard.tsx', 'components/club/PollBlock.tsx', 'utils/clubPoll.ts'] },
  'club-poll-composer': { route: `/club/${IDS.club.eastside}`, ready: 'Eastside Sand Social', actions: [{ tap: 'club-new-poll' }], sources: ['components/club/PollComposerSheet.tsx', 'hooks/useClubPollActions.ts'] },
  // Club colors (Dec 5 2026): the owner's editor, scrolled to it.
  'club-style': { route: `/club/${IDS.club.eastside}`, ready: 'Eastside Sand Social', fullPage: true, actions: [{ tap: 'club-edit' }, { wait: 300 }, { scroll: 950 }, { wait: 300 }], sources: ['components/club/ClubStyleEditor.tsx', 'components/club/ClubPaint.tsx', 'utils/clubStyle.ts', 'utils/clubPalette.ts', 'lib/imagePixels.web.ts', 'hooks/club/useClubStyle.ts'] },
  // A game from a club with colors, in the feed.
  'events-feed-club': { route: '/?surface=sand', ready: 'Sand Doubles at Butler', fullPage: true, sources: ['components/EventCard.tsx', 'components/club/ClubPaint.tsx', 'utils/clubStyle.ts'] },
  'club-edit': { form: true, route: `/club/${IDS.club.eastside}`, ready: 'Eastside Sand Social', actions: [{ tap: 'club-edit' }, { wait: 300 }], sources: ['components/club/ClubEditForm.tsx', 'hooks/club/useClubEdit.ts', 'utils/clubForm.ts', 'components/ClubLocationField.tsx', 'components/MajorCityAutocomplete.tsx'] },
  'club-delete-dialog': { route: `/club/${IDS.club.eastside}`, ready: 'Eastside Sand Social', actions: [{ tap: 'club-delete' }, { wait: 400 }], sources: ['hooks/club/useDeleteClub.ts', 'components/ui/ConfirmDialog.tsx'] },
  'club-leave-dialog': { route: `/club/${IDS.club.indoor}`, ready: 'Austin Indoor League', actions: [{ tap: 'club-leave' }, { wait: 400 }], sources: ['app/(app)/club/[id].tsx', 'components/ui/useConfirmDialog.tsx', 'components/ui/ConfirmDialog.tsx'] },
  'find-a-team': { route: '/find-a-team/shots-program-4', ready: 'Happy to be the 4th', sources: ['app/(app)/find-a-team/**', 'components/programs/FreeAgent*.tsx', 'hooks/useFreeAgents.ts', 'hooks/programs/teams/api.ts', 'utils/freeAgents.ts'] },
  'find-a-team-sheet': { route: '/find-a-team/shots-program-4', ready: 'Happy to be the 4th', actions: [{ tap: 'free-agent-start' }, { wait: 400 }], sources: ['components/programs/FreeAgentSheet.tsx'] },
  'find-a-team-guest': { route: '/find-a-team/shots-program-4', signedIn: false, ready: 'looking for a team', sources: ['app/(app)/find-a-team/**'] },
  'club-detail-guest': { route: `/club/${IDS.club.indoor}`, signedIn: false, ready: 'Austin Indoor League', sources: ['app/(app)/club/[id].tsx', 'hooks/useClub.ts'] },
  'club-create': { form: true, route: '/club/create', sources: ['app/(app)/club/create.tsx', 'components/ClubLocationField.tsx', 'components/MajorCityAutocomplete.tsx'] },

  // ── Search (#176) ──────────────────────────────────────────────────────
  'search': { route: '/search?q=sand', ready: 'Sand Doubles at Butler', sources: ['app/(app)/search.tsx', 'hooks/useSearch.ts', 'hooks/useRecentSearches.ts', 'utils/search.ts', 'hooks/search/api.ts', 'hooks/search/rules.ts', 'components/search/SearchSection.tsx', 'components/search/SearchRow.tsx'] },
  'search-league': { route: '/search?q=league', ready: 'Leagues and tournaments', sources: ['app/(app)/search.tsx', 'hooks/search/api.ts', 'hooks/search/rules.ts', 'components/search/SearchSection.tsx', 'components/ExternalProgramCard.tsx'] },
  'search-player': { route: '/search?q=ethan', ready: 'Ethan Park', sources: ['app/(app)/search.tsx', 'hooks/search/api.ts', 'hooks/search/rules.ts', 'components/search/SearchRow.tsx', 'lib/memberSearch.ts'] },
  'search-empty': { route: '/search?q=zzzz', ready: 'Nothing matches', sources: ['app/(app)/search.tsx'] },
  'search-guest': { route: '/search?q=zilker', signedIn: false, ready: 'Grass Triples at Zilker', sources: ['app/(app)/search.tsx', 'hooks/useSearch.ts'] },

  // ── Chat ────────────────────────────────────────────────────────────────
  // Mark all read (Dec 8 2026): the line over the list while chats are unread, and the list once tapped.
  'chat-read-all': { route: '/chat', ready: 'Jordan', actions: [{ tap: 'chat-read-all' }, { wait: 600 }], sources: ['app/(app)/(tabs)/(main)/chat.tsx', 'components/chat/ChatInbox.tsx', 'hooks/chat/useChatInbox.ts', 'hooks/useConversations.ts'] },
  'chat-list': { route: '/chat', ready: 'Jordan', sources: ['app/(app)/(tabs)/(main)/chat.tsx', 'components/chat/ChatInbox.tsx', 'hooks/chat/useChatInbox.ts', 'hooks/useConversations.ts', 'hooks/useChatUnread.tsx', 'hooks/useOpenDm.ts'] },
  'chat-conversation': {
    route: `/chat/${IDS.conversation.jordan}`, ready: 'Bringing the good ball',
    sources: ['app/(app)/chat/**', 'components/chat/**', 'hooks/chat/**', 'utils/chatComposer.ts', 'components/ChatMessageList*.tsx', 'components/MessageBubble.tsx', 'components/ReactionPicker.tsx', 'hooks/useMessages.ts', 'hooks/useSilencedUsers.ts'],
  },
  'chat-delete-dialog': {
    route: `/chat/${IDS.conversation.jordan}`, ready: 'Bringing the good ball',
    actions: [{ contextClick: 'Emma and I are in' }, { wait: 400 }, { click: 'Delete' }, { wait: 400 }],
    sources: ['app/(app)/chat/[id].tsx', 'components/ReactionPicker.tsx', 'components/ui/useConfirmDialog.tsx'],
  },
  // Send a game in chat (Dec 8 2026): the share sheet (vteam people first, then the outside row) and the card in a chat.
  'event-send-sheet': { route: `/event/${E.sundaySand}`, ready: 'Butler Park', actions: [{ tap: 'event-share-button' }, { wait: 500 }], sources: ['components/share/**', 'hooks/chat/useSendGame.ts', 'utils/sendGame.ts', 'components/event/EventHeaderActions.tsx'] },
  'event-send-picked': { route: `/event/${E.sundaySand}`, ready: 'Butler Park', actions: [{ tap: 'event-share-button' }, { wait: 500 }, { tap: `send-game-face-c:${IDS.conversation.jordan}` }, { tap: `send-game-face-c:${IDS.conversation.clubChat}` }, { wait: 200 }], sources: ['components/share/**', 'utils/sendGame.ts'] },
  'chat-game': { route: `/chat/${IDS.conversation.priya}`, ready: 'Need one more', sources: ['components/chat/ChatGameCard.tsx', 'hooks/chat/useChatGame.ts', 'utils/chatGame.ts', 'components/MessageBubble.tsx'] },
  'chat-club': { route: `/chat/${IDS.conversation.clubChat}`, ready: 'shared album', sources: ['app/(app)/chat/**', 'components/chat/**', 'hooks/chat/**', 'utils/chatComposer.ts', 'components/ChatMessageList*.tsx', 'components/MessageBubble.tsx'] },

  // ── Profile ─────────────────────────────────────────────────────────────
  'profile-own': {
    route: '/profile', ready: 'Maya',
    sources: ['app/(app)/(tabs)/(main)/profile/**', 'components/profile/**', 'components/ProfileAvatar.tsx', 'components/BadgeIcon.tsx', 'hooks/useMyProfile.ts', 'hooks/useAdminMetrics.ts', 'hooks/useBadges.ts', 'constants/badges.ts', 'constants/badgeArtwork.ts', 'assets/badges/**', 'hooks/profile/**'],
  },
  'profile-sign-out-dialog': { route: '/profile', ready: 'Maya', actions: [{ tap: 'profile-sign-out' }, { wait: 400 }], sources: ['components/profile/ProfileMenu.tsx', 'hooks/useSignOut.ts', 'components/ui/ConfirmDialog.tsx'] },
  'profile-edit-link': { route: '/profile?edit=1', ready: 'First Name', sources: ['app/(app)/(tabs)/(main)/profile/**', 'components/profile/EditProfileForm.tsx', 'hooks/useUrlParam.ts'] },
  'profile-own-guest': { route: '/profile', signedIn: false, sources: ['app/(app)/(tabs)/(main)/profile/**', 'components/SignInPrompt.tsx'] },
  'chat-guest': { route: '/chat', signedIn: false, ready: 'Chat with your club', sources: ['app/(app)/(tabs)/(main)/chat.tsx', 'components/SignInPrompt.tsx'] },
  'profile-other': {
    route: `/profile/${P.jordanr}`, ready: 'Jordan',
    sources: ['app/(app)/profile/**', 'app/(app)/(tabs)/profile/**', 'components/profile/**', 'components/ProfileAvatar.tsx', 'components/BadgeIcon.tsx', 'constants/badges.ts', 'constants/badgeArtwork.ts', 'assets/badges/**', 'hooks/profile/**', 'hooks/friends/**'],
  },

  // ── Settings ────────────────────────────────────────────────────────────
  'settings-account': { route: '/settings/account', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/account.tsx'] },
  'settings-experimental': { route: '/settings/experimental', ready: 'Scorekeeper', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/experimental.tsx', 'constants/experiments.ts', 'components/scoresheet/MatchRow.tsx'] },
  scorekeeper: { route: '/scorekeeper?mode=official', ready: 'New match', sources: ['app/(app)/scorekeeper/index.tsx', 'components/scoresheet/MatchRow.tsx', 'hooks/useSavedMatches.ts'] },
  'scorekeeper-simple': { route: '/scorekeeper', ready: 'serves first', sources: ['app/(app)/scorekeeper/index.tsx', 'components/scoresheet/SimpleScorePanel.tsx', 'hooks/useSimpleScore.ts', 'lib/simpleScore.ts'] },
  'scorekeeper-simple-play': { route: '/scorekeeper', ready: 'serves first', actions: [{ tap: 'simple-point-A' }, { tap: 'simple-point-A' }, { tap: 'simple-point-B' }, { wait: 300 }], sources: ['app/(app)/scorekeeper/index.tsx', 'components/scoresheet/SimpleScorePanel.tsx', 'hooks/useSimpleScore.ts', 'lib/simpleScore.ts'] },
  'scorekeeper-new': { route: '/scorekeeper/new', ready: 'NET', sources: ['app/(app)/scorekeeper/new.tsx', 'components/scoresheet/CourtLayout.tsx', 'components/scoresheet/CourtSpot.tsx', 'lib/scoresheet/rules.ts'] },
  'settings-display': { route: '/settings/display', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/display.tsx', 'contexts/textScale.tsx', 'lib/appearance.ts', 'lib/appearance.web.ts', 'constants/colorScheme.ts', 'components/settings/**', 'utils/textSizeSlider.ts'] },
  'settings-notifications': {
    route: '/settings/notifications', ready: 'Clubs and tournaments',
    sources: [...SETTINGS, 'app/(app)/(tabs)/settings/notifications.tsx', 'components/settings/NotificationGroupRows.tsx', 'constants/notifications.ts', 'utils/notificationPrefs.ts', 'utils/reminders.ts', 'hooks/useUserSettings.ts', 'hooks/settings/api.ts'],
  },
  'settings-history': { route: '/settings/history', ready: 'Halloween Warm-up', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/history.tsx', 'hooks/history/**'] },
  'settings-hosted': { route: '/settings/hosted', ready: 'Sand Doubles at Butler', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/hosted.tsx', 'hooks/history/**', 'hooks/profile/**'] },
  'settings-cheers': { route: '/settings/cheers', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/cheers.tsx', 'components/CheerRadarChart.tsx', 'hooks/profile/**'] },
  'settings-badges': { route: '/settings/badges', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/badges.tsx', 'components/BadgeIcon.tsx', 'constants/badges.ts', 'constants/badgeArtwork.ts', 'assets/badges/**', 'hooks/useBadges.ts', 'hooks/profile/**'] },
  'settings-badge-link': { route: '/settings/badges?badge=event_attendee', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/badges.tsx', 'hooks/useUrlParam.ts'] },
  'settings-feedback': { route: '/settings/feedback', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/feedback.tsx'] },
  // Submit with nothing filled in: what's missing, under each field (#228).
  'settings-feedback-errors': { route: '/settings/feedback', ready: 'Submit', actions: [{ click: 'Submit' }, { wait: 300 }], sources: [...SETTINGS, 'app/(app)/(tabs)/settings/feedback.tsx', 'utils/feedbackForm.ts'] },
  // Pay to join with Squarespace (#448): the host's connected store and a payment nobody matched.
  'settings-payments': { route: '/settings/payments', ready: 'Austin Sand Club', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/payments.tsx', 'hooks/usePaymentStores.ts'] },
  'settings-hidden': { route: '/settings/hidden', ready: 'ACES Volleyball', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/hidden.tsx', 'hooks/useHiddenFeed.ts', 'utils/hiddenFeed.ts', 'hooks/useUserSettings.ts'] },
  // Played with (#442): people from your recent games, each with Add friend.
  'settings-friends': { route: '/settings/friends', ready: 'Played with recently', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/friends.tsx', 'components/profile/PlayedWithCard.tsx', 'components/profile/FriendButton.tsx', 'hooks/usePlayedWith.ts', 'utils/playedWith.ts', 'hooks/friends/**'] },
  'settings-silenced': { route: '/settings/silenced', ready: 'Hannah', sources: [...SETTINGS, 'app/(app)/(tabs)/settings/silenced.tsx', 'hooks/useSilencedUsers.ts'] },
  'admin-metrics': { route: '/settings/metrics', ready: 'Daily active people', sources: METRICS },
  'admin-metrics-events': { route: '/settings/metrics', ready: 'Outside sign-ups', actions: [{ scroll: 2250 }, { wait: 400 }], sources: METRICS },
  'admin-metrics-live': { route: '/settings/metrics?tab=live', ready: 'By platform', sources: METRICS },
  'admin-metrics-people': { route: '/settings/metrics?tab=people', ready: 'Sessions 30d', sources: METRICS },
  'admin-metrics-retention': { route: '/settings/metrics?tab=retention', ready: 'Guests who signed up', sources: METRICS },
  'admin-metrics-search': { route: '/settings/metrics?tab=search', ready: 'Top searches', sources: METRICS },
  'admin-metrics-refunds': { route: '/settings/metrics?tab=refunds', ready: 'When they asked', sources: METRICS },
  'admin-metrics-person': { route: `/settings/metrics/${P.jordanr}`, ready: 'Recent sessions', sources: METRICS },

  // ── Tournaments ─────────────────────────────────────────────────────────
  'tournaments-list': { route: '/tournaments', ready: 'Halloween Sand Classic', sources: ['app/(app)/tournaments.tsx', 'hooks/useTournamentList.ts', 'utils/tournamentList.ts', 'components/events/AllTournamentsLink.tsx', 'hooks/useExternalPrograms.ts', 'hooks/programs/api.ts', 'components/ExternalProgramCard.tsx', 'components/programs/ProgramSection.tsx'] },
  'leagues': { route: '/leagues', ready: 'Sunday Indoor Volleyball', sources: ['app/(app)/leagues.tsx', 'hooks/useExternalPrograms.ts', 'hooks/programs/api.ts', 'utils/externalPrograms.ts', 'components/ExternalProgramCard.tsx', 'components/programs/ProgramSection.tsx', 'components/events/LeaguesLink.tsx'] },
  // A guest (#784): the tournaments first, Sign in in the header, one line at the end.
  'tournaments-guest': { route: '/tournaments', signedIn: false, ready: 'Turkey Spikes', sources: ['app/(app)/tournaments.tsx', 'components/SignInButton.tsx', 'hooks/useExternalPrograms.ts', 'components/ExternalProgramCard.tsx', 'components/programs/ProgramSection.tsx'] },
  'tournaments-list-past': { route: '/tournaments', ready: 'Halloween Sand Classic', actions: [{ tap: 'tournaments-past' }], sources: ['app/(app)/tournaments.tsx', 'hooks/useTournamentList.ts', 'utils/tournamentList.ts'] },
  'tournament-schedule-link': { route: `/tournament/${T.upcoming}?tab=schedule`, ready: 'Halloween Sand Classic', sources: [...TOURNAMENT_DETAIL, 'hooks/useUrlParam.ts', 'utils/urlViews.ts', 'components/ShareLinkButton.tsx'] },
  'tournament-overview': { route: `/tournament/${T.upcoming}`, ready: 'Halloween Sand Classic', sources: TOURNAMENT_DETAIL },
  'tournament-teams': { route: `/tournament/${T.upcoming}`, ready: 'Halloween Sand Classic', actions: [{ tap: 'tournament-tab-teams', text: 'Teams' }], sources: TOURNAMENT_DETAIL },
  'tournament-schedule': { route: `/tournament/${T.upcoming}`, ready: 'Halloween Sand Classic', actions: [{ tap: 'tournament-tab-schedule', text: 'Schedule' }], sources: TOURNAMENT_DETAIL },
  'tournament-overview-past': { route: `/tournament/${T.past}`, ready: 'Fall Doubles Cup', sources: TOURNAMENT_DETAIL },
  'tournament-results': { route: `/tournament/${T.past}`, ready: 'Fall Doubles Cup', actions: [{ tap: 'tournament-tab-results', text: 'Results' }], sources: TOURNAMENT_DETAIL },
  'tournament-discussion': { route: `/tournament/${T.upcoming}`, ready: 'Halloween Sand Classic', actions: [{ tap: 'tournament-tab-discussion', text: 'Discussion' }], sources: TOURNAMENT_DETAIL },
  // The public, read-only page (#282): a guest, and a signed-in player outside the club.
  'tournament-public-guest': { route: `/tournament/${T.shared}`, signedIn: false, ready: 'Halloween Sand Classic', sources: [...TOURNAMENT_DETAIL, 'utils/publicTournament.ts'] },
  'tournament-public-member-of-none': { route: `/tournament/${T.shared}`, ready: 'Halloween Sand Classic', actions: [{ tap: 'tournament-tab-teams', text: 'Teams' }], sources: [...TOURNAMENT_DETAIL, 'utils/publicTournament.ts'] },
  'tournament-create': { form: true, route: '/tournament/create', ready: 'Who can see it', sources: TOURNAMENT_WIZARD },
  // #402: the host's edit, seeded from the saved tournament; then How it plays (host picker, Save and tell N players).
  'tournament-edit': { form: true, route: `/tournament/edit/${T.upcoming}`, ready: 'Who can see it', sources: TOURNAMENT_WIZARD },
  'tournament-edit-solo': { form: true, route: `/tournament/edit/${T.upcoming}`, ready: 'Who can see it', actions: [{ tap: 'team-mode-solo' }, { wait: 200 }], sources: TOURNAMENT_WIZARD },
  'tournament-edit-save': { form: true, route: `/tournament/edit/${T.upcoming}`, ready: 'Who can see it', actions: [...wizardSteps(1), { scroll: 4000 }, { wait: 300 }], sources: TOURNAMENT_WIZARD },
  // Each rule's sheet (#605): a screen of its own, or nothing measures its steppers and switches.
  'tournament-edit-format': { form: true, route: `/tournament/edit/${T.upcoming}`, ready: 'Who can see it', actions: [...wizardSteps(1), { tap: 'tournament-line-format' }, { wait: 400 }], sources: TOURNAMENT_WIZARD },
  'tournament-edit-scoring': { form: true, route: `/tournament/edit/${T.upcoming}`, ready: 'Who can see it', actions: [...wizardSteps(1), { tap: 'tournament-line-scoring' }, { wait: 400 }, { tap: 'tournament-scoring-own' }, { tap: 'tournament-ties' }, { wait: 200 }], sources: TOURNAMENT_WIZARD },
  'tournament-edit-closes': { form: true, route: `/tournament/edit/${T.upcoming}`, ready: 'Who can see it', actions: [...wizardSteps(1), { tap: 'tournament-line-closes' }, { wait: 400 }], sources: TOURNAMENT_WIZARD },
  'tournament-edit-levels': { form: true, route: `/tournament/edit/${T.upcoming}`, ready: 'Who can see it', actions: [...wizardSteps(1), { tap: 'tournament-line-levels' }, { wait: 400 }], sources: TOURNAMENT_WIZARD },
  'tournament-solo-overview': { route: `/tournament/${T.open}`, ready: 'Winter 4s Shuffle', sources: [...TOURNAMENT_DETAIL, 'utils/soloTeams.ts'] },
  'tournament-make-teams': { route: `/tournament/make-teams/${T.open}`, ready: 'Emma', sources: ['app/(app)/tournament/make-teams/[id].tsx', 'utils/soloTeams.ts'] },
  'tournament-make-teams-drawn': { route: `/tournament/make-teams/${T.open}`, ready: 'Emma', actions: [{ tap: 'shuffle-teams', text: 'Shuffle teams' }, { wait: 400 }], sources: ['app/(app)/tournament/make-teams/[id].tsx', 'utils/soloTeams.ts'] },

  // ── Auth and legal (signed out) ─────────────────────────────────────────
  login: { route: '/login', signedIn: false, sources: ['app/(auth)/login.tsx', 'app/(auth)/_layout.tsx', 'components/auth/**', 'components/brand/**', 'components/legal/**', 'components/GoogleLogo.tsx', 'components/Input.tsx'] },
  'login-code': { route: '/login?mode=code', signedIn: false, ready: 'Sign in with a code', sources: ['app/(auth)/login.tsx', 'components/auth/**'] },
  register: { route: '/register', signedIn: false, sources: ['app/(auth)/register.tsx', 'app/(auth)/_layout.tsx', 'components/auth/**', 'components/brand/**', 'components/legal/**', 'components/Input.tsx'] },
  // A guest who tapped Join (#229): the game they're joining, above the Sign in | Sign up switch.
  'register-join-context': {
    route: '/register', signedIn: false, ready: "YOU'RE JOINING",
    sessionStorage: opts => ({ 'vteam.pendingAction': joinIntent(opts) }),
    sources: ['app/(auth)/register.tsx', 'components/auth/JoinContextCard.tsx', 'utils/pendingAction.ts'],
  },
  // Back on that game after signing in: one tap to grab the spot.
  'event-join-intent-sheet': {
    route: `/event/${E.nextWeekIndoor}`, ready: 'Grab your spot?',
    sessionStorage: opts => ({ 'vteam.pendingAction': joinIntent(opts) }),
    sources: [...EVENT_DETAIL, 'components/event/JoinIntentSheet.tsx', 'utils/pendingAction.ts'],
  },
  'reset-password': { route: '/reset-password', signedIn: false, sources: ['app/(auth)/reset-password.tsx', 'app/(auth)/_layout.tsx'] },
  'reset-password-expired': { route: '/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired', signedIn: false, sources: ['app/(auth)/reset-password.tsx', 'utils/recoveryLink.ts', 'lib/passwordReset.ts'] },
  terms: { route: '/terms', signedIn: false, sources: ['app/terms.tsx', 'components/legal/**', 'constants/legal.ts', 'utils/legalMarkdown.ts'] },
  privacy: { route: '/privacy', signedIn: false, sources: ['app/privacy.tsx', 'components/legal/**', 'constants/legal.ts', 'utils/legalMarkdown.ts'] },
}

/** Shown when a shared file changes (or a frontend file no screen claims). */
export const DEFAULT_SCREENS = ['events-feed', 'event-details', 'clubs-list', 'chat-conversation', 'profile-own', 'tournament-overview', 'settings-notifications', 'login']

/** Files that affect every screen: a change here means DEFAULT_SCREENS. */
export const SHARED_SOURCES = [
  'components/ui/**', 'components/Button.tsx', 'components/Input.tsx', 'components/Toast.tsx', 'components/tour/**', 'components/WebStackContentTransition.tsx', 'components/DocScrollView.tsx',
  'constants/theme.ts', 'constants/styles.ts', 'constants/navigation.ts', 'constants/layout.ts', 'constants/copy.ts', 'constants/index.ts', 'constants/banners.ts', 'constants/tours.ts',
  'app/_layout.tsx', 'app/+html.tsx', 'app/(app)/_layout.tsx', 'app/(app)/(tabs)/_layout.tsx', 'contexts/**', 'lib/**', 'utils/index.ts', 'utils/routes.ts', 'utils/authGate.ts',
  'assets/**', 'app.json', 'babel.config.js', 'metro.config.js', 'package.json', 'package-lock.json', 'public/**',
]

/** Files that never change what a screen looks like. */
export const IGNORED_SOURCES = [
  '__tests__/**', 'e2e/**', 'docs/**', 'scripts/**', 'supabase/**', '.github/**', 'api/**', '**/*.md', 'types/database.ts', 'playwright.config.ts', 'jest.setup.js',
  'eas.json', 'vercel.json', '.env*', '.gitignore', 'tsconfig.json', '**/*.test.*',
]
