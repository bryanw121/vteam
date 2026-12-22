/**
 * The host form's pure core (#188 part 1): the empty and prefilled form, the
 * form from an event being edited, the dates a save creates, and the `events`
 * columns a save writes. Moved out of `app/(app)/host.tsx` so it is tested
 * without the screen, and so a save RPC (part 4) and club poll prefill use the
 * same rules.
 */
import { DEFAULT_DURATION_MINUTES, SURFACE_LABELS } from '../constants'
import { venueByName } from '../constants/feedRegions'
import { HOST_FORM_ERRORS } from '../constants/hostFormErrors'
import { DEFAULT_GAME_TYPE, DEFAULT_MAX_PLAYERS, MAX_SERIES_GAMES } from '../constants/events'
import { isSurface, parsePrice, priceTextProblem } from './index'
import { nextFullHour } from './datePicker'
import { parsePrefillDate } from './clubPoll'
import { generateEventDates } from './recurrence'
import { parseEventDate } from './eventDate'
import { fromCityWall, toCityWall } from './cityTime'
import type { CreateEventForm, HostMoreOptions, EventEditSource, HostFormCheck, HostFormParams, HostFormProblem, HostLastGame, HostRecurrence, HostVenue, PlaceCoordinates, TablesInsert, UserEventTemplate } from '../types'

/**
 * A new game starts at the next full hour at least an hour away, never "now" (a host who changed
 * nothing posted a game that had started). The form's `date` is a city-wall Date (#527: its local
 * fields are the game city's clock, so a travelling host's 7:00 PM is 7:00 PM at the court);
 * `formStart` / `eventDates` give instants.
 */
export function emptyForm(now: Date = new Date()): CreateEventForm {
  return {
    title: '',
    description: '',
    location: '',
    locationLatitude: null,
    locationLongitude: null,
    date: nextFullHour(now),
    durationMinutes: DEFAULT_DURATION_MINUTES,
    maxAttendees: DEFAULT_MAX_PLAYERS,
    priceText: '',
    venmoHandle: '',
    requiresApproval: false,
    surface: null,
  }
}

/**
 * A new event's form with what a link passed in: Book a court ("Already booked?
 * Create a vteam event for it") sends the venue, its surface and a cap; a club
 * poll's winning time (#175) sends the start and the question as the title.
 * Anything malformed is ignored.
 */
export function formFromParams(base: CreateEventForm, params: HostFormParams, nowMs: number = Date.now()): CreateEventForm {
  const cap = parseInt(params.maxAttendees ?? '', 10)
  const date = parsePrefillDate(params.date, nowMs)
  const title = typeof params.title === 'string' ? params.title.trim() : ''
  return {
    ...base,
    maxAttendees: Number.isFinite(cap) && cap > 0 ? cap : base.maxAttendees,
    location: typeof params.location === 'string' ? params.location.slice(0, 200) : '',
    surface: isSurface(params.surface) ? params.surface : base.surface,
    ...(date ? { date: toCityWall(date) } : {}),
    ...(title ? { title: title.slice(0, 100) } : {}),
  }
}

/**
 * The edit form's fields from an event row (the edit fetch, or the cached detail row). A name the
 * form wrote itself stays its own to write, so moving the game renames it too.
 */
export function formFromEvent(data: EventEditSource): CreateEventForm {
  const own = autoTitle({ surface: isSurface(data.surface) ? data.surface : null, location: data.location ?? '' }, null)
  return {
    title: data.title === own ? '' : data.title,
    description: data.description ?? '',
    location: data.location ?? '',
    locationLatitude: data.latitude ?? null,
    locationLongitude: data.longitude ?? null,
    date: toCityWall(parseEventDate(data.event_date)),
    durationMinutes: data.duration_minutes ?? DEFAULT_DURATION_MINUTES,
    maxAttendees: data.max_attendees,
    // 0 is free, like no price: "0.00" would open the form as Venmo without an amount.
    priceText: Number(data.price ?? 0) > 0 ? Number(data.price).toFixed(2) : '',
    venmoHandle: data.venmo_handle ?? '',
    requiresApproval: data.requires_approval ?? false,
    surface: isSurface(data.surface) ? data.surface : null,
  }
}

/** The instant the form's start stands for (the form keeps the city's wall clock). */
export function formStart(form: CreateEventForm): Date {
  return fromCityWall(form.date)
}

/**
 * Every start time a save creates, as instants: one for a single game, the series when Repeat is
 * on (may be empty). The series is stepped on the city's wall clock, so a weekly 7:00 PM game stays
 * at 7:00 PM across a clock change.
 */
export function eventDates(form: CreateEventForm, recurrence: HostRecurrence): Date[] {
  return generateEventDates(form.date, recurrence.enabled, recurrence.days, recurrence.cadence, recurrence.endDate).map(d => fromCityWall(d))
}

/**
 * Everything that stops a save, in the order the form shows it: each names its field, which draws
 * the words and scrolls into view. The start and the place are checked only for a new game: a past
 * or running game can still be edited, and so can an older one saved without a place.
 */
export function hostFormProblems(form: CreateEventForm, recurrence: HostRecurrence, check: HostFormCheck): HostFormProblem[] {
  const problems: HostFormProblem[] = []
  const add = (field: HostFormProblem['field'], message: string) => { problems.push({ field, message }) }
  const isNew = !check.isEdit
  if (!form.title.trim()) add('title', HOST_FORM_ERRORS.title)
  // A game without coordinates shows in every city's feed (utils/feedRegion gameInFeedRegion).
  if (isNew && !form.location.trim()) add('location', HOST_FORM_ERRORS.place)
  else if (isNew && !hasCoordinates(form)) add('location', HOST_FORM_ERRORS.placeAgain)
  if (isNew && formStart(form).getTime() <= check.nowMs) add('date', HOST_FORM_ERRORS.past)
  // Squarespace without a product, or Venmo without an amount, would post a free game.
  const badPrice = check.payMode === 'venmo' ? priceTextProblem(form.priceText) : null
  if (badPrice) add('price', badPrice)
  else if (check.payMode === 'venmo' && parsePrice(form.priceText) === null) add('price', HOST_FORM_ERRORS.venmoPrice)
  else if (check.payMode === 'squarespace' && !check.hasProduct) add('price', HOST_FORM_ERRORS.product)
  if (isNew && recurrence.enabled) {
    const games = eventDates(form, recurrence).length
    if (games === 0) add('repeat', HOST_FORM_ERRORS.repeatEnd)
    else if (games > MAX_SERIES_GAMES) add('repeat', HOST_FORM_ERRORS.repeatTooMany)
  }
  return problems
}

function hasCoordinates(form: CreateEventForm): boolean {
  return form.locationLatitude != null && form.locationLongitude != null
}

/** The place's name when the form has only that (a template, Book a court): what `useHostPlace` looks up. */
export function placeToFind(form: CreateEventForm): string | null {
  return form.location.trim() && !hasCoordinates(form) && !venueByName(form.location) ? form.location : null
}

/** The form with its place on the map: a listed venue's coordinates, or the ones the host's last game there had (`found`). */
export function withPlace(form: CreateEventForm, found: PlaceCoordinates | null): CreateEventForm {
  if (!form.location.trim() || hasCoordinates(form)) return form
  const at = venueByName(form.location) ?? found
  return at ? { ...form, locationLatitude: at.latitude, locationLongitude: at.longitude } : form
}

type EventColumns = Omit<TablesInsert<'events'>, 'event_date' | 'created_by'>

/**
 * The `events` columns a save writes, apart from the start time and the host.
 * Text → number for the price happens here, once: the form keeps it as typed so
 * a host can type "5.50" at all. A Venmo handle is kept only for a paid game.
 */
export function eventColumns(form: CreateEventForm, clubId: string | null): EventColumns {
  const price = parsePrice(form.priceText)
  return {
    title: form.title,
    description: form.description || null,
    location: form.location || null,
    latitude: form.locationLatitude,
    longitude: form.locationLongitude,
    duration_minutes: form.durationMinutes,
    max_attendees: form.maxAttendees,
    club_id: clubId,
    price,
    venmo_handle: price && price > 0 ? (form.venmoHandle.trim() || null) : null,
    requires_approval: form.requiresApproval,
    surface: form.surface,
  }
}


/**
 * Up to five distinct venues from the host's latest events (newest first), for the location field's
 * quick picks. One saved without coordinates is left out (unless it is a listed venue): a new game
 * there couldn't be posted.
 */
export function recentVenuesFrom(rows: { location: string | null; latitude: number | null; longitude: number | null; surface?: string | null }[]): HostVenue[] {
  const seen = new Set<string>()
  const unique: HostVenue[] = []
  for (const e of rows) {
    const at = e.latitude != null && e.longitude != null ? e : venueByName(e.location)
    if (e.location && at && !seen.has(e.location)) {
      seen.add(e.location)
      unique.push({ display: e.location, latitude: at.latitude, longitude: at.longitude, surface: isSurface(e.surface) ? e.surface : null })
    }
  }
  return unique.slice(0, 5)
}

/** The next time that weekday and hour come round in the city, a whole number of weeks on. */
export function sameSlotNext(eventDate: string, now: Date = new Date()): Date {
  const next = toCityWall(parseEventDate(eventDate))
  const today = toCityWall(now)
  while (next <= today) next.setDate(next.getDate() + 7) // wall clock: a week on, across a clock change
  return next
}

/** A new game starting from the host's last one: its weekday, time, length, player limit and Venmo handle, all on screen to change. Never its place or price. */
export function formFromLast(form: CreateEventForm, last: HostLastGame, now: Date = new Date()): CreateEventForm {
  return {
    ...form,
    date: sameSlotNext(last.event_date, now),
    durationMinutes: last.duration_minutes ?? form.durationMinutes,
    maxAttendees: last.max_attendees,
    venmoHandle: last.venmo_handle ?? '',
  }
}

/** Post again: everything the old game had, on its next free weekday slot. */
export function formAgain(data: EventEditSource, now: Date = new Date()): CreateEventForm {
  return { ...formFromEvent(data), date: sameSlotNext(data.event_date, now) }
}

/** The days the When block offers: the next five, and the picked one when it is further out (or past, on an edit). */
export function dayChoices(picked: Date, now: Date = new Date(), count = 5): Date[] {
  const today = toCityWall(now)
  const days = Array.from({ length: count }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i))
  if (days.some(d => sameDay(d, picked))) return days
  const own = new Date(picked.getFullYear(), picked.getMonth(), picked.getDate())
  return own < days[0] ? [own, ...days.slice(0, count - 1)] : [...days.slice(0, count - 1), own]
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** `day`'s date at the time already picked. */
export function onDay(day: Date, time: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes()) // wall clock: the form's own value
}

/** What a game is called when its host types nothing: "Sand open play at Butler Park". */
export function autoTitle(form: Pick<CreateEventForm, 'surface' | 'location'>, typeName: string | null): string {
  const type = typeName ?? DEFAULT_GAME_TYPE
  const what = form.surface ? `${SURFACE_LABELS[form.surface]} ${type.toLowerCase()}` : type
  const place = form.location.split(',')[0].trim()
  return (place ? `${what} at ${place}` : what).slice(0, 100)
}

/** A saved template applied to the form: its text and cap; the template has no coordinates, so `withPlace` finds them. */
export function formWithTemplate(form: CreateEventForm, t: Pick<UserEventTemplate, 'title' | 'description' | 'location' | 'max_attendees'>): CreateEventForm {
  return {
    ...form,
    title: t.title,
    description: t.description ?? '',
    location: t.location ?? '',
    locationLatitude: null,
    locationLongitude: null,
    maxAttendees: t.max_attendees,
  }
}

/**
 * The host form's More options card (Dec 2 2026): one line saying what the
 * fields inside it are set to, so a host can publish without opening it.
 * "Once · All levels · Anyone can join".
 */
export function moreOptionsSummary(o: HostMoreOptions): string {
  const parts = [
    o.repeatCount == null ? null : o.repeatCount > 1 ? `${o.repeatCount} games` : 'Once',
    o.skillNames.length > 0 ? o.skillNames.join(', ') : 'All levels',
    o.requiresApproval ? 'You approve who joins' : 'Anyone can join',
    o.clubName,
    o.bringCount > 0 ? `${o.bringCount} to bring` : null,
  ].filter((p): p is string => !!p)
  return parts.join(' · ')
}

/**
 * Whether anything inside More options differs from a new game's defaults
 * (an edit, a template, a repeat): then the card
 * starts open so the host sees what is set. A club alone doesn't count: the
 * summary names it.
 */
export function moreOptionsChanged(o: HostMoreOptions): boolean {
  return o.skillNames.length > 0 || o.description.trim() !== '' || o.bringCount > 0
    || o.requiresApproval || (o.repeatCount ?? 1) > 1 || o.saveAsTemplate
}

/** The title a save uses: what the host typed, else the game's own (`autoTitle`). */
export function titleForSave(title: string, auto: string): string {
  return title.trim() || auto
}
