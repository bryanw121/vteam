/**
 * Schelagg (now named Skelly: github.com/bryanw121/skelly, skellyevents.com) is a separate public project that
 * aggregates Austin volleyball schedules and court availability. vteam only
 * reads from it: these are the only places its URLs are written.
 */

/** Live API (Vercel): /api/courts and /api/check. The project kept this address when it was renamed Skelly. */
export const SCHELAGG_API_BASE = 'https://schelagg.vercel.app'

/**
 * Static site (GitHub Pages). `data/courts.json` has the same shape as /api/courts, rebuilt ~every 15 min.
 * Pages follows the repository's name with no redirect: the repository was renamed schelagg -> skelly on
 * Nov 19, 2026, which moved every file here (and the two database imports, see migration 20261120033000).
 */
export const SCHELAGG_SITE_BASE = 'https://bryanw121.github.io/skelly'

/** Days of court availability to load (the booking screen's day strip). */
export const COURTS_DAYS = 7

/** Court data older than this gets a "may be out of date" note (the static file refreshes ~every 15 min). */
export const COURTS_OLD_AFTER_MS = 45 * 60_000

/** How long the live API gets before the booking screen falls back to the static file. */
export const COURTS_API_TIMEOUT_MS = 6_000

/** Last-mile check before opening an outside session's sign-up link: past this, just open it. */
export const SESSION_CHECK_TIMEOUT_MS = 1_500

/** The hour grid on the booking screen starts here (minutes after midnight) unless a venue opens earlier. */
export const COURT_GRID_START_MIN = 6 * 60

/** Free windows shorter than this are left out of a facility's "Free ..." summary. */
export const COURT_MIN_FREE_MIN = 30

/**
 * Booking systems a venue uses behind the scenes, which mean nothing to a player ("Details on
 * ACTIVE" read as random words, Nov 2026). A sign-up label naming one drops it ("Details on
 * ACTIVE" -> "Details and sign-up"); labels naming the venue or group ("Book on Volleyworld",
 * "Register on ACES", "Sign up on Reclub") stay as they are. Lower case.
 */
export const BOOKING_PLATFORMS = ['active', 'active.com', 'activenet', 'leagueapps', 'arketa', 'acuity', 'acuity scheduling', 'teamup', 'mindbody', 'eventbrite']

/**
 * Names a sign-up label may show because players know them: venues, groups and the community
 * apps they post on. A label naming anything not here or in BOOKING_PLATFORMS fails the daily
 * integration run (outsideSessions.int.spec.ts), so new wording from Skelly gets a decision
 * (show it: add it here; hide it: BOOKING_PLATFORMS) before players puzzle over it. Lower case.
 */
export const KNOWN_SIGNUP_NAMES = ['reclub', 'volleyworld', 'aces', 'sweatpals', 'meetup', 'atx beach', 'the sports garden', 'sports garden']
