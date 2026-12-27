import type { LeaveReason } from '../types'

/** User-facing copy shared across screens. */

/** The app's name as people see it: the browser tab title on web and the iOS home-screen label. */
/**
 * The "opens another site" arrow, always drawn as text: a bare ↗ (U+2197) turns into a blue emoji
 * tile on iPhones (Dec 3 2026, the outside session sheet's Directions and Book on Volleyworld).
 * The text variation selector (U+FE0E) keeps it in the label's font and colour.
 */
export const EXTERNAL_ARROW = '\u2197\uFE0E'

export const APP_NAME = 'VTeam'
/** Badge on feed cards for games and tournaments made in vteam (not outside sessions). */
export const HOSTED_ON_VTEAM = `Hosted on ${APP_NAME}`

/** Alert body for a failed write when there is nothing more specific to say. */
export const GENERIC_ERROR_MESSAGE = 'Something went wrong. Please try again.'

/** A list or profile that failed to load (not "not found"): shown with Retry (#185). */
export const PROFILE_LOAD_ERROR = "Couldn't load this profile. Check your connection and try again."
export const EVENT_LOAD_ERROR = "Couldn't load this game. Check your connection and try again."
export const SILENCED_LOAD_ERROR = "Couldn't load who you blocked. Check your connection and try again."
export const HISTORY_LOAD_ERROR = "Couldn't load your games. Check your connection and try again."
export const CHEERS_LOAD_ERROR = "Couldn't load your cheers. Check your connection and try again."

/** Shown when a join raced the last spot and the database saved it as waitlisted. */
export const EVENT_JUST_FILLED_TITLE = 'Game just filled up'
export const EVENT_JUST_FILLED_BODY =
  "The last spot was taken a moment before you. You're on the waitlist and will be notified if you get in."

/** A chat the viewer isn't in, or that doesn't exist (an old link, a chat they left). */
export const CHAT_UNAVAILABLE_COPY = { title: "This chat isn't available", action: 'Go to Chat' } as const

/** Alert body for a failed write that is almost certainly a connectivity problem. */
export const NETWORK_ERROR_MESSAGE = 'Check your connection and try again.'

/** The server refused text with a word VTeam doesn't allow (objectionable_content, App Review 1.2). */
export const BLOCKED_WORDS_MESSAGE = `That has words ${APP_NAME} doesn't allow. Change them and try again.`

/** The server refused a direct message: the other person blocked the sender (blocked_by_recipient). */
export const BLOCKED_BY_RECIPIENT_MESSAGE = "This person isn't taking messages from you."
/** Body of the toast when save_event fails: it is one transaction, so nothing landed (#389). */
export const HOST_SAVE_FAILED_MESSAGE = 'Nothing was saved. Check your connection and try again.'
/** A write failed because vteam's server isn't answering (timeouts, gateway errors: #289), not the player's connection. */
export const SERVER_DOWN_MESSAGE = `${APP_NAME}'s server isn't answering, so nothing was saved. Try again in a minute.`
/** ServerStatusBar and the server-down screen state (#289). */
/** The beta site's label (beta.vteamvolleyball.com, `components/BetaSiteBadge`). */
export const BETA_SITE_COPY = {
  badge: 'Beta site · test data',
} as const

export const SERVER_DOWN_COPY = {
  barTitle: `${APP_NAME} isn't answering`,
  barOffline: `Can't reach ${APP_NAME}`,
  offlineBody: 'Check your connection',
  retrying: (seconds: number) => `Trying again in ${seconds} s`,
  trying: 'Trying again…',
  retry: 'Retry',
  stateTitle: `${APP_NAME} isn't answering right now`,
  stateBody: "It's our server, not your connection. We'll keep trying and show this as soon as it's back.",
  stateOfflineTitle: "You're offline",
  stateOfflineBody: 'Check your connection. This will load as soon as you are back online.',
  /** The bar while offline (#556): what's on screen is what this device saved. */
  barOfflineTitle: "You're offline",
  savedAt: (time: string) => `Showing what was saved at ${time}. Times and spots may be out of date.`,
  savedEarlier: 'Showing what was saved on this device. Times and spots may be out of date.',
  backOnline: 'Back online · updated',
  /** The chip on a game's cover while offline: how old this copy is ("Saved 2 h ago"). */
  savedAgo: (age: string) => `Saved ${age}`,
  notSavedTitle: "This game isn't saved on this device",
  notSavedBody: "The games you're going to or hosting are saved for you. This one will load when you're back online.",
  seeSaved: 'See saved games',
  commentsOffline: "Comments will load when you're back online.",
} as const

/** Write controls while offline (#556): disabled, never queued. */
export const NEEDS_CONNECTION_COPY = {
  action: 'Needs a connection',
  hint: 'You are offline. Try again when you are back online.',
  comment: 'Comments need a connection',
  vote: 'Voting needs a connection',
  search: 'Search needs a connection',
  changes: 'Changes need a connection',
  photo: 'Changing your photo needs a connection',
} as const
/** The error screen after a render error (#316). */
export const CRASH_COPY = {
  title: 'This screen hit a snag',
  body: "We've been told about it. Trying again clears the copy of your screens saved on this device and loads them fresh.",
  tryAgain: 'Try again',
  goToEvents: 'Go to Events',
  againTitle: 'Still not working',
  againBody: `Reloading starts ${APP_NAME} from scratch. Nothing saved on your account is lost.`,
  reload: `Reload ${APP_NAME}`,
  report: 'Report the problem',
  reportTitle: (screen: string) => `App crashed on ${screen}`,
  reportDetails: (screen: string, when: string, version: string) => `Crashed on ${screen} at ${when} (app ${version}).\n\nWhat I was doing: `,
} as const
/** A deploy while the tab was open (#359): the tab reloads into the new build. */
export const UPDATE_COPY = {
  updatingTitle: `Getting the latest ${APP_NAME}…`,
  updatingBody: `${APP_NAME} was just updated.`,
  toastChunk: `${APP_NAME} was updated while you were away. Tap again to open that screen.`,
  toastResume: `${APP_NAME} was updated while you were away.`,
  offlineTitle: "Couldn't load this screen",
  offlineBody: "Check your connection, then try again.",
  retry: 'Try again',
} as const
/** Events feed: a refresh failed while older (cached or saved) events are on screen. */
export const FEED_STALE_NOTICE = "Couldn't refresh. These may be out of date. Tap to retry."

/** Display label per skill tier, lowest to highest (insertion order is the display order). `open` is tournament-only. */
/** Skill levels, best first (Open, AA+, A, BB, B, C, D): pickers and chips list them in this order (#401). */
export const SKILL_LEVEL_LABELS: Record<string, string> = {
  open: 'Open', aa_plus: 'AA+', a: 'A', bb: 'BB', b: 'B', c: 'C', d: 'D',
}

/** Approval-gated events: told to the player before they tap (event page, feed card) and echoed in the host form. */
export const APPROVAL_REQUIRED_NOTE = 'The host reviews requests for this game'

/** Username sign-in: the same message for an unknown username and a wrong password (no account enumeration). */
export const INCORRECT_USERNAME_OR_PASSWORD = 'Incorrect username or password'
/** Email sign-in: the same message for an unknown email and a wrong password. */
export const INCORRECT_EMAIL_OR_PASSWORD = 'Incorrect email or password'

// ─── No-show flag (#151) ───────────────────────────────────────────────────────
/** Roster ⋯ menu (hosts and co-hosts, from the start until 2 hours after the end). */
export const NO_SHOW_MARK_LABEL = 'Mark as no-show'
export const NO_SHOW_UNDO_LABEL = 'Undo no-show'
export const NO_SHOW_MARK_SUBTITLE = (until: string) => `No points for this game. You can undo until ${until}.`
export const NO_SHOW_UNDO_SUBTITLE = (until: string) => `They get points with everyone else at ${until}.`
/** Badge on a flagged roster card. A non-breaking hyphen: the card's text column is narrow on phones. */
export const NO_SHOW_BADGE = 'No\u2011show'

/** Running late (#800): the game page's card and the roster badge. */
export const RUNNING_LATE_COPY = {
  title: 'Running late?',
  prompt: (host: string) => `Tell ${host} so they can plan the first teams.`,
  minutes: (n: number) => `${n} min`,
  sent: (host: string) => `Sent to ${host}`,
  undo: 'Undo',
  badge: (n: number) => `${n} min late`,
  badgeLabel: (n: number) => `Running ${n} minutes late`,
  failed: "Couldn't tell the host",
} as const
/** One line above the roster for hosts during the window. */
export const NO_SHOW_HOST_NOTE = (flagged: number, pointsAt: string) =>
  flagged === 0
    ? `Game started. Tap ⋯ on anyone who didn't come. Everyone else gets points at ${pointsAt}.`
    : `${flagged} no-show${flagged === 1 ? '' : 's'}. Everyone else gets points at ${pointsAt}.`
/** The flagged player's own card on Details. */
export const NO_SHOW_PLAYER_TITLE = 'Marked as a no-show'
export const NO_SHOW_PLAYER_BODY =
  "The host marked you as not attending, so this game earns no points. If that's a mistake, message the host."
export const NO_SHOW_MESSAGE_HOST = 'Message host'

/** The inbox's first page didn't load (ScreenState's error block, with Retry). */
export const NOTIFICATIONS_LOAD_FAILED = "Couldn't load your notifications."

/** Shown in place of someone who deleted their account (e.g. the other side of a DM). */
export const DELETED_USER_LABEL = 'Deleted user'
/**
 * The event footer's buttons (Dec 3 2026: sentence case like every other button, and "game"
 * like the leave sheet it opens; it said "Join event" / "Leave Waitlist"). Checks find these
 * buttons by testID, never by these words.
 */
export const EVENT_FOOTER_COPY = {
  join: 'Join game',
  leave: 'Leave game',
  joinWaitlist: 'Join waitlist',
  leaveWaitlist: 'Leave waitlist',
  request: 'Request to join',
  cancelRequest: 'Cancel request',
  requestAgain: 'Request again',
} as const

/**
 * Calling off a game (Dec 21 2026). Each line is what the server does (cancel_event): players are told, and only
 * spots paid through the linked Squarespace store are settled.
 */
export const CANCEL_GAME_COPY = {
  menu: { cancel: 'Cancel game', delete: 'Delete game' },
  cancelTitle: 'Cancel this game?',
  told: 'Players will be told.',
  toldPaid: 'Players will be told. Anyone who paid gets an open play credit.',
  toldTournament: 'Players will be told. Paid spots come to you as refund requests.',
  keep: 'Keep it',
  confirm: { cancel: 'Cancel it', delete: 'Delete it' },
  deleteTitle: 'Delete this game?',
  deleteBody: "Nobody else is in it. You can't undo this.",
  cancelled: 'Game cancelled. Players have been told.',
  failed: "Couldn't cancel the game",
  started: "It has started, so it stays in its players' history.",
  hostOnly: 'Only the host can cancel it.',
  /** On the page of a cancelled game. */
  chip: 'Cancelled',
  footer: 'This game was cancelled',
} as const

/** The leave sheet (#171): what leaving costs, said before it happens. Lines come from utils/leaveConsequences.ts. */
export const LEAVE_COPY = {
  title: 'Leave this game?',
  leave: 'Leave game',
  stay: 'Stay in',
  /** Above the reason chips; `{host}` is the host's display name. */
  reasonPrompt: 'Tell {host} why (optional, sent as a message)',
  notePlaceholder: 'Add a note...',
  dmFailed: "Left, but the message didn't send",
  messageHost: 'Message host',
} as const

/** Reason chips on the leave sheet, in display order. The label is what the host reads in the DM. */
export const LEAVE_REASONS: ReadonlyArray<{ id: LeaveReason; label: string }> = [
  { id: 'something_came_up', label: 'Something came up' },
  { id: 'sick', label: 'Sick' },
  { id: 'injured', label: 'Injured' },
  { id: 'work', label: 'Work' },
]

/** Longest note the leave sheet sends to the host. */
export const LEAVE_NOTE_MAX = 280

/**
 * One line per level, shown under each option in player setup and the profile
 * editor (#156), so a new player doesn't have to guess what "BB" means.
 * Consistency separates the middle levels, and pass accuracy gives players
 * something to check themselves against, as in the published club/league
 * definitions (Boomtown, Philly, Rockland, Xoso, Cambridge). NAGVA publishes
 * no per-level wording.
 */
export const SKILL_LEVEL_HINTS: Record<string, string> = {
  d: 'New to volleyball; just getting the ball back over the net',
  c: "Learning to pass, set and hit, but it doesn't always come off",
  b: 'Past beginner; knows the skills and is building consistency',
  bb: 'Can do every skill, but not every time; about 7 in 10 passes on target',
  a: 'Consistent in every skill; about 9 in 10 passes on target; varsity or club level',
  aa_plus: 'Fast, high-level play; college or open-level tournaments',
}

/** Player setup after sign-up (#156). */
export const PLAYER_SETUP_COPY = {
  skip: 'Skip',
  back: 'Back',
  next: 'Next',
  done: 'Done',
  stepOf: (n: number, total: number) => `Step ${n} of ${total}`,
  positionTitle: 'What do you play?',
  positionBody: 'Pick any that fit. Hosts use this to balance teams.',
  notSure: 'Not sure yet',
  levelTitle: "What's your level?",
  levelBody: "Your best guess is fine. You can change it on your profile any time.",
  cityTitle: 'Where do you play?',
  cityBody: "We'll show games and open gyms near you.",
  cityLabel: 'Home city',
  liveNow: 'Live now',
  liveNowNote: (city: string) => `${city}: sessions from local venues are in the feed today.`,
} as const

/** The host's team builder on the People tab (#149). */
export const TEAM_MODE_COPY = {
  groupLabel: 'How to split teams',
  random: 'Random',
  balanced: 'Balanced',
  randomButton: 'Randomize',
  balanceButton: 'Balance',
  average: (tier: string) => `avg ${tier}`,
  setters: (n: number) => `${n} setter${n === 1 ? '' : 's'}`,
} as const


/** Under outside leagues and tournaments (Leagues, Tournaments). */
/** Tournaments for a guest (#784): the list first, then what signing in adds. */
export const TOURNAMENTS_GUEST_COPY = {
  more: "Your clubs' tournaments show here too.",
  signInLabel: "Sign in to see your clubs' tournaments",
  empty: 'Open tournaments around here show up when organizers post them.',
} as const

export const PROGRAMS_SOURCE_NOTE = `From each organizer's sign-up page, checked twice a day by Schelagg. Prices, caps and deadlines change: confirm on their page before you pay. Sign-up happens on their site, not in ${APP_NAME}.`

/** The "Grab your spot?" sheet a guest sees back on the game after signing up or in (#229). */
export const JOIN_INTENT_COPY = {
  /** `{name}`: their first name, or "you're signed in" without one. */
  title: (name: string | null) => (name ? `You're signed in, ${name}` : "You're signed in"),
  question: 'Grab your spot?',
  join: 'Join the game',
  /** A paid game, like its page's Join button. */
  joinFor: (price: string) => `Join · ${price}`,
  waitlist: 'Join the waitlist',
  request: 'Request to join',
  waitlistNote: "It's full right now: you'll get a spot if someone drops.",
  requestNote: 'The host approves each player.',
  notNow: 'Not now',
  setupTitle: "You're in!",
  setupBody: 'Tell us how you play, so hosts and teammates know. It takes 30 seconds.',
  setup: 'Set up my profile',
  later: 'Later',
} as const

/** Settings → Notifications → Push on this device (#189, components/settings/WebPushCard.tsx). */
/** When the phone refuses something (notifications, photos, location): where to turn it on. */
export const PHONE_SETTINGS_COPY = {
  open: 'Open settings',
  pushBlocked: "Off in your phone's settings",
} as const

export const WEB_PUSH_COPY = {
  title: 'Push on this device',
  ask: `Get reminders before your games, waitlist spots and messages, even when ${APP_NAME} is closed.`,
  turnOn: 'Turn on notifications',
  on: 'Notifications are on for this browser.',
  turnOff: 'Turn off on this device',
  blocked: "Notifications are blocked for this site: turn them on in your browser's settings, then come back.",
  unsupported: `This browser can't show notifications from ${APP_NAME}. The iPhone and Android apps can.`,
  installIntro: 'iPhone shows notifications only from apps on your Home Screen. It takes a moment:',
  installSteps: [
    'Tap the Share button (the square with an arrow) at the bottom of Safari.',
    'Choose Add to Home Screen, then Add.',
    `Open ${APP_NAME} from your Home Screen and come back here to turn notifications on.`,
  ],
  failed: "Couldn't turn on notifications. Please try again.",
  /** The line under "You're going" on a game page (#189), until dismissed or turned on. */
  nudge: 'Get a reminder before this game?',
  nudgeAction: 'Turn on notifications',
  nudgeInstall: 'How to get reminders',
  nudgeDismiss: 'Not now',
} as const

/** seen_banners id for the "Get a reminder?" line (#189): dismissed once, never shown again. */
export const WEB_PUSH_NUDGE_ID = 'web-push-nudge-v1'

/** Court queue for open play (#333): People tab. */
export const COURT_QUEUE_COPY = {
  title: 'Courts',
  live: 'Live',
  ended: 'Ended',
  start: 'Start court queue',
  startHint: 'Tap who won after each game; everyone sees who is on and who is next.',
  needsTeams: 'Save at least two teams to run the courts.',
  court: (n: number) => `Court ${n}`,
  won: (team: string) => `${team} won`,
  upNext: 'Up next',
  nobodyWaiting: 'Every team is on a court.',
  undo: 'Undo',
  rules: 'Rules',
  end: 'End',
  restart: 'Start again',
  streak: (team: string, n: number) => `${team}: ${n} ${n === 1 ? 'win' : 'wins'} in a row`,
  ruleLabel: (stayMax: number | null | 'both_off') =>
    stayMax === 'both_off' ? 'Both teams off each game' : stayMax === null ? 'Winners stay' : `Winners stay · max ${stayMax}`,
  youOnCourt: (team: string, court: number) => `You're on ${team} · on Court ${court} now`,
  youNext: (team: string) => `You're on ${team} · up next`,
  youWaiting: (team: string, ahead: number) => `You're on ${team} · ${ahead} ${ahead === 1 ? 'team' : 'teams'} ahead of you`,
  playing: (a: string, b: string) => `${a} vs ${b} is playing now`,
  updated: (mins: number) => (mins < 1 ? 'updated just now' : `updated ${mins} min ago`),
  tonight: 'Tonight',
  record: (w: number, l: number) => `${w}–${l}`,
  conflict: 'Someone else updated the courts. Showing their version.',
  failed: "Couldn't update the courts",
  setupTitle: 'Courts & rules',
  courtsLabel: 'Courts',
  ruleHeading: 'After each game',
  stayOption: (n: number) => `Winners stay, up to ${n} in a row`,
  stayAlways: 'Winners always stay',
  bothOff: 'Both teams off',
  save: 'Save',
  moveUp: (team: string) => `Move ${team} up`,
  moveDown: (team: string) => `Move ${team} down`,
} as const

/** The outside session sheet (#348): a session another venue runs, opened from its card. */
export const OUTSIDE_SESSION_COPY = {
  cardAction: 'Details & sign-up',
  notOnVteam: `Not run on ${APP_NAME}`,
  directions: 'Directions',
  alsoOn: 'Also on',
  moreHere: (n: number) => `${n} more here`,
  share: 'Share',
  hide: 'Hide',
  close: 'Close',
  gone: "That session isn't listed anymore",
  loading: 'Loading the session',
} as const

/** The sheet for an outside tournament or league (#395). */
export const PROGRAM_SHEET_COPY = {
  directions: 'Directions',
  findTeam: 'Find a team',
  scores: 'Scores & brackets',
  scoresOpen: 'Live scores, pools and brackets',
  hide: 'Hide',
  gone: "That one isn't listed anymore",
  cardAction: 'Details & sign-up',
} as const

/** The loading screen (components/splash): a line under the logo, and tips that rotate while it waits. */
export const SPLASH_CAPTION = 'Finding games near you…'
export const SPLASH_TIPS = [
  'Tap ⋯ on a card to hide games you don\'t want.',
  `Games hosted on ${APP_NAME} earn points: 2 for open play, 5 for tournaments.`,
  'Give up to 5 cheers to teammates after every game.',
] as const

/**
 * Settings pages' headers (#377): `ScreenHeader` drawn once by `settings/_layout.tsx`, keyed by
 * the route under `settings/`. Titles match the Profile menu rows that open them (components/profile/ProfileMenu.tsx).
 * Every settings route needs an entry (`__tests__/settingsHeaders.test.ts`).
 */
export const SETTINGS_SCREENS: Record<string, { title: string; kicker?: string }> = {
  account: { title: 'Account settings' },
  'ad-free': { title: 'Go ad-free' },
  badges: { title: 'Badges' },
  cheers: { title: 'Cheers' },
  'delete-account': { title: 'Delete account' },
  display: { title: 'Display' },
  experimental: { title: 'Experiments' },
  feedback: { title: 'Help & feedback' },
  friends: { title: 'Friends' },
  hidden: { title: 'Hidden in feed' },
  history: { title: 'Games I played' },
  hosted: { title: 'Games I host' },
  'metrics/index': { title: 'Admin metrics', kicker: 'Admin' },
  'metrics/[id]': { title: 'Person', kicker: 'Admin metrics' },
  notifications: { title: 'Notifications' },
  payments: { title: 'Payments' },
  silenced: { title: 'Blocked people' },
}
/** Events feed filter button & sheet, and "You're signed up" rail (#423). */
/** Search (#730). Every search box says `searchPrompt`, and names only what Search finds (`__tests__/searchFinds.test.tsx`). */
export const SEARCH_COPY = {
  prompt: 'Search games, leagues, players',
  /** Guests can't look players up. */
  promptGuest: 'Search games, leagues, clubs',
  programs: 'Leagues and tournaments',
  places: 'Places',
  players: 'Players',
  hosts: 'Hosts',
  clubs: 'Clubs',
  hosting: (games: number) => (games === 1 ? 'Hosting 1 game' : `Hosting ${games} games`),
  seeAll: (n: number) => `See all ${n}`,
  nothing: (q: string) => `Nothing matches "${q}"`,
  allGames: 'See all games',
} as const

/** What a search box says to this viewer. */
export const searchPrompt = (guest: boolean) => (guest ? SEARCH_COPY.promptGuest : SEARCH_COPY.prompt)

export const FEED_FILTER_COPY = {
  filter: 'Filter',
  sheetTitle: 'Filter games',
  typeHeading: 'Type',
  surfaceHeading: 'Surface',
  clear: 'Clear',
  showGames: (n: number) => `Show ${n} ${n === 1 ? 'game' : 'games'}`,
  /** The Distance section (#709), shown once the device's location is known. */
  distanceHeading: 'Distance',
  distanceAny: 'Any',
  /** A Distance chip, like the Filter pill and a saved filter's name: "10 mi". */
  distanceChip: (n: string, unit: string) => `${n} ${unit}`,
  distanceHint: 'Games within this distance of where you are now. Your location stays on this phone.',
  signedUpTitle: "You're signed up",
} as const

/** Status pills on the "You're signed up" rail: each says what it's waiting on, not a bare "Pending". */
export const MY_EVENT_STATUS_COPY = {
  requested: 'Waiting on host',
} as const

/** Events feed day picker (Dec 4 2026): the "Any day" pill and its calendar sheet. */
export const FEED_DAY_COPY = {
  any: 'Any day',
  sheetTitle: 'Pick days',
  /** The hint under the title (Dec 7 2026, picking a range like Google Flights). */
  hintStart: 'Tap a start day',
  hintEnd: (day: string) => `Tap an end day, or Show for just ${day}`,
  show: (n: number) => `Show ${n} ${n === 1 ? 'game' : 'games'}`,
  /** The key under the calendar: the lavender band, and the dot. */
  windowKey: 'Next month',
  gamesKey: 'Games',
  clear: 'Show any day',
  notShown: 'not shown yet',
  noGames: 'no games',
  games: 'games',
  /** Screen-reader text for the striped block at the end of the feed. */
  windowEnd: (lastDay: string) => `That's everything we show, through ${lastDay}`,
} as const

/** Club or host filter and saved filters on Events (#557). */
export const SAVED_FILTER_COPY = {
  hostHeading: 'Club or host',
  hostSearch: 'Find a club or host',
  noHosts: 'No clubs or hosts with games here yet',
  save: 'Save this filter',
  saveTitle: 'Save this filter',
  nameLabel: 'Name',
  notify: 'Tell me about new games',
  notifyNote: 'At most 3 a day, from the clubs and hosts in this filter.',
  saveButton: 'Save',
  savedRow: 'Saved',
  manageTitle: 'Saved filter',
  rename: 'Save changes',
  delete: 'Delete filter',
  saved: (name: string) => `Saved "${name}"`,
  full: 'You can save up to 10 filters. Delete one first.',
  clear: 'Clear this filter',
} as const

export const SETTINGS_KICKER = 'Settings'

/** A game made from a club time poll (#673): its voters hear first. */
export const POLL_GAME_COPY = {
  /** Under Create game on a closed poll (owners). */
  hearFirst: (n: number) => (n === 1 ? 'The 1 who picked it hears first' : `The ${n} who picked it hear first`),
  /** The host form's card: its label, and the switch. */
  kicker: 'From your poll',
  tell: (n: number, time: string) => `Tell the ${n} who picked ${time}`,
  tellHint: 'They hear as soon as you post. The rest of the club gets the usual new game alert.',
  /** The saved toast's line when voters were told. */
  told: (n: number) => (n === 1 ? 'Your game is live, and 1 player who picked this time was told.' : `Your game is live, and ${n} players who picked this time were told.`),
} as const

/**
 * Digits in the emailed sign-in / confirm code. Must match live's Supabase
 * setting (Authentication → Sign In / Providers → Email → Email OTP length):
 * on Dec 12 2026 live sent 8 digits while the app cut input at 6, so code
 * sign-in couldn't work. scripts/auth-mail-health.mjs fails when they differ.
 */
export const EMAIL_CODE_LENGTH = 6

/** Blocking a player (App Review 1.2). Stored as a chat silence; the server refuses their DMs and friend requests. */
export const BLOCK_COPY = {
  body: "They can't message you or send you friend requests, and you won't see their messages, comments or posts. Undo anytime under Profile → Blocked people.",
  confirm: 'Block',
  menu: 'Block user',
} as const

/** Forms a host fills in (#708): New game, New club and the tournament wizard share one header. */
export const FORM_COPY = {
  subtitle: 'You can change anything later.',
  /** Edit game: what a save does to the people in it. */
  editGameSubtitle: 'Players get a message if you change the time or place.',
  /** "Step 1 of 5 · Basics" under the tournament wizard's title. */
  step: (n: number, of: number, name: string) => `Step ${n} of ${of} · ${name}`,
} as const

/** New club and Edit club (#708). */
export const CLUB_FORM_COPY = {
  createTitle: 'New club.',
  editTitle: 'Edit club.',
  whoCanJoinHint: 'Open: players join with one tap. Invite only: everyone can find the club, and an owner adds members.',
} as const
