/**
 * Layout breakpoints (px, viewport width). Every "is this the wide layout?"
 * decision reads from here so the sidebar layout, the tab layout and the pager
 * all flip at the same width.
 */
export const BREAKPOINTS = {
  /**
   * At or above this width, web shows the sidebar layout and each tab is its own
   * route; below it, web uses the bottom tab bar (and native always does).
   */
  sidebar: 768,
  /** Wide web shows the left rail (shortcuts, your clubs) at or above this width. */
  leftRail: 1280,
} as const

/** The wide-web frame (Dec 2 2026, after Facebook's desktop layout). */
export const DESKTOP = {
  /** The top bar's height. */
  topBar: 64,
  /** The left rail's width. */
  leftRail: 300,
  /** Chat's list, left of the open chat (Messenger's layout, Dec 21 2026): at most this wide. */
  chatList: 360,
  /** The Events feed's column: two cards per row (v2, #470), centred between the rails. */
  feedColumn: 680,
  /** Other pages' content (Profile, Clubs, Chat, Settings): centred, never wider. */
  page: 1040,
  /** Profile (yours and other players'): one centred column, like the phone (Bryan, Dec 5 2026). */
  profileColumn: 640,
} as const

/** Desktop Events feed: a busy day shows this many games, then "Show N more". */
export const DESKTOP_DAY_GAMES = 4

/** The phone tab bar (#426, components/nav/TabBar). */
export const TAB_BAR = {
  /** How far above the pill the feed fades out (part of the bar's height, so content still clears it). */
  fade: 20,
  /** The pill's own height on web (68 + its 1 px outline top and bottom); with the fade and bottom padding it gives the first-paint estimate of the bar. */
  pillHeight: 70,
} as const
