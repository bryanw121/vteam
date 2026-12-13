import type { EventCardRsvpHandler, EventWithDetails, ForecastSummary, FriendGoing, Tag } from './index'

/** What both event cards show about a game (`eventCardModel`, utils/eventCardModel.ts, #360). */
export type EventCardModel = {
  isAttending: boolean
  /** Waitlisted / Requested / Needs approval / Denied: a status pill instead of one-tap RSVP. */
  awaiting: string | null
  attendeeCount: number
  /** Null when the game has no cap. */
  spotsLeft: number | null
  isFull: boolean
  /** 0–1, for the capacity bar. */
  fillRatio: number
  typeTags: Tag[]
  skillTags: Tag[]
  isTournament: boolean
  /** Accent colour (date numeral, bar): warm for tournaments, primary otherwise. */
  accent: string
  previews: NonNullable<EventWithDetails['attendee_previews']>
  /** Players beyond the avatar previews ("+4"). */
  overflow: number
  surfaceLabel: string | null
  day: string
  date: number
  time: string
  /** "Today", "Tomorrow" or "Sat, Dec 12" in the game's city: the card's day when no `DayHeader` is above it (#659). */
  dayLabel: string
  /** The game is over: the card says who went instead of spots left, and offers no Join. */
  ended: boolean
}

/** Props both cards take. */
export type EventCardProps = {
  event: EventWithDetails
  /** "6.8 mi" from the viewer (#709), on the venue line; absent when unknown. */
  distance?: string
  /** Where Back from the event goes (defaults to the current path). */
  from?: string
  currentUserId?: string | null
  onRsvp?: EventCardRsvpHandler
  /** The parent's RSVP write for this event is in flight (survives a remount, unlike the local spinner). */
  rsvpPending?: boolean
  /** My friends going (useFriendsGoing), best friends first (#15). */
  friendsGoing?: FriendGoing[]
  /** Weather chip for an outdoor event (#165); the feed works it out (`useFeedForecasts`). */
  forecast?: ForecastSummary | null
  /** Leave room top-right for the feed's ⋯ button (`FeedItemShell`). */
  menuInset?: boolean
  /** The Events feed marks vteam's own games among outside ones: outline + "Hosted on vteam" badge. */
  hosted?: boolean
  /**
   * A `DayHeader` above already says the day (#659), so the time pill shows only the time.
   * Without it the pill reads "Sat, Dec 12 · 4:00 PM": a card never leaves a player guessing the day.
   * `__tests__/eventCardDay.test.ts` fails when a file passes this without drawing a `DayHeader`.
   */
  underDayHeader?: boolean
  /** The list already knows the viewer played (Games I played), when the row carries no attendance. */
  viewerWent?: boolean
}

export type RowEventCardProps = EventCardProps & {
  /** Leave out the date block: the desktop feed's day header already says the day. */
  hideDate?: boolean
}

/** The two card layouts the shared pieces draw for. */
export type EventCardVariant = 'hero' | 'row'
