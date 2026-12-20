import React, { memo, useMemo } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, useWrappingRow } from './ui/Text'
import { TimePill } from './ui'
import { HostedBadge } from './eventCard/HostedBadge'
import { FriendsGoingLine } from './FriendsGoingLine'
import { AttendeeStack } from './eventCard/AttendeeStack'
import { RsvpButton } from './eventCard/RsvpButton'
import { shared, theme, COMPACT_TEXT_SCALE, TIGHT_TEXT_SCALE } from '../constants'
import { eventPrefetchProps } from '../hooks/event/prefetch'
import { useEventCardActions } from '../hooks/useEventCardActions'
import { endedLine, eventCardModel } from '../utils/eventCardModel'
import type { EventCardProps, RowEventCardProps } from '../types'
import { ClubPaint } from './club/ClubPaint'
import { clubStyleOf } from '../utils/clubStyle'

/**
 * The two event cards (#360, #423). What they say comes from `eventCardModel`
 * (utils/eventCardModel.ts, pure and tested), what a tap does from
 * `useEventCardActions`; the avatars and the RSVP button are shared pieces in
 * components/eventCard. Styles are `shared.ec*`.
 */

/** Room kept top-right for the feed's ⋯ button (32pt plus a gap). */
const MENU_INSET = 36

function spotsText(m: ReturnType<typeof eventCardModel>, maxAttendees: number | null | undefined): string {
  if (maxAttendees == null) return `${m.attendeeCount} going`
  if (m.isFull) return 'Full · waitlist'
  const n = m.spotsLeft ?? 0
  return `${n} ${n === 1 ? 'spot' : 'spots'} left`
}

// ─── EventCard: phone feed, search, history, hosted, club page, recap ─────────

function EventCardInner({ event, distance, from, currentUserId, onRsvp, rsvpPending, friendsGoing, menuInset = false, hosted = false, underDayHeader = false, viewerWent = false }: EventCardProps) {
  const m = useMemo(() => eventCardModel(event, currentUserId), [event, currentUserId])
  const { open, rsvp, rsvpLoading } = useEventCardActions(event, { from, onRsvp, rsvpPending })
  // "Venue · 6.8 mi · Sand": the distance (#709) right after the place it measures.
  const place = [event.location, event.location ? distance : null, m.surfaceLabel].filter(Boolean).join(' · ')
  const club = clubStyleOf(event.clubs)

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      testID="event-card"
      {...(event._isTournament ? null : eventPrefetchProps(event.id))}
      onPress={open}
      style={shared.ecHero}
    >
      {/* Cover (Party invite, #423): 112-pt colour block carrying only the hosted badge and title. */}
      <View style={[shared.ecCover, { backgroundColor: club ? club.colors[0] : m.isTournament ? theme.colors.coverTournament : theme.colors.coverOpen }]}>
        {club ? <ClubPaint colors={club.colors} layout={club.layout} /> : null}
        <View pointerEvents="none" style={shared.ecCoverRing} />
        <View pointerEvents="none" style={shared.ecCoverDot} />
        {hosted && (
          <View style={[shared.ecHeroChips, { paddingRight: menuInset ? MENU_INSET : 0, marginBottom: 0 }]}>
            <HostedBadge onCover />
          </View>
        )}
        {club && event.clubs ? (
          <Text style={shared.ecCoverClub} testID="event-card-club">{`${event.clubs.name} · ${m.isTournament ? 'Tournament' : 'Open play'}`}</Text>
        ) : null}
        {/* Already the biggest words on the card: 1.3× at most, so "Intermediate" stays whole on a 320-px phone (#605). */}
        <Text style={shared.ecHeroTitle} maxFontSizeMultiplier={TIGHT_TEXT_SCALE}>{event.title}</Text>
      </View>

      <View style={shared.ecBody}>
        <View style={shared.ecHeroMain}>
          <View style={shared.ecHeroInfo}>
            {/* Line 1: time pill · place */}
            <View style={shared.ecHeroWhen}>
              <TimePill label={underDayHeader ? m.time : `${m.dayLabel} · ${m.time}`} testID="event-card-time" />
              {!!place && (
                <Text style={[shared.ecHeroWhere, { flexGrow: 1, flexShrink: 1, flexBasis: 110 }]}>
                  {place}
                </Text>
              )}
            </View>
            {/* Line 2: avatars · spots left */}
            <View style={shared.ecHeroWho}>
              <AttendeeStack previews={m.previews} overflow={m.overflow} variant="hero" />
              <Text style={shared.ecHeroSpots} testID={m.ended ? 'event-card-ended' : undefined}>
                {m.ended ? endedLine({ ...m, isAttending: m.isAttending || viewerWent }, !!currentUserId && event.created_by === currentUserId) : spotsText(m, event.max_attendees)}
              </Text>
            </View>
          </View>
          {onRsvp && !m.ended && (
            <RsvpButton variant="hero" isAttending={m.isAttending} awaiting={m.awaiting} loading={rsvpLoading} onToggle={() => void rsvp(m.isAttending)} />
          )}
        </View>

        <FriendsGoingLine going={friendsGoing} />
      </View>
    </TouchableOpacity>
  )
}

export const EventCard = memo(EventCardInner) as typeof EventCardInner

// ─── RowEventCard: desktop feed ───────────────────────────────────────────────

function RowEventCardInner({ event, distance, from, currentUserId, onRsvp, rsvpPending, friendsGoing, menuInset = false, hideDate = false, hosted = false }: RowEventCardProps) {
  const m = useMemo(() => eventCardModel(event, currentUserId), [event, currentUserId])
  const { open, rsvp, rsvpLoading } = useEventCardActions(event, { from, onRsvp, rsvpPending })
  const club = clubStyleOf(event.clubs)
  // Join drops under "6 spots left" when big text leaves no room beside it (#605).
  const wraps = useWrappingRow(60)
  const tint = club ? club.colors[0] : m.isTournament ? theme.colors.warm + '22' : theme.colors.primary + '18'
  const dateInk = club ? theme.colors.white : m.accent

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      testID="event-card"
      {...(event._isTournament ? null : eventPrefetchProps(event.id))}
      onPress={open}
      style={[shared.ecRow, hosted && shared.ecHosted]}
    >
      {club ? <View pointerEvents="none" style={shared.ecRowClubStripe} testID="event-card-club-stripe"><ClubPaint colors={club.colors} layout={club.layout === 'solid' ? 'solid' : 'bands'} /></View> : null}
      <View pointerEvents="none" style={shared.ecRowWatermark} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={shared.ecRowWatermarkText}>{m.isTournament ? '🏆' : '🏐'}</Text>
      </View>

      {!hideDate && (
        <View style={[shared.ecRowDate, { backgroundColor: tint, overflow: 'hidden' }]}>
          {club ? <ClubPaint colors={club.colors} layout={club.layout} /> : null}
          <Text maxFontSizeMultiplier={COMPACT_TEXT_SCALE} style={[shared.ecRowDateDay, { color: dateInk }]}>{m.day}</Text>
          <Text maxFontSizeMultiplier={TIGHT_TEXT_SCALE} style={[shared.ecRowDateNum, { color: dateInk }]}>{m.date}</Text>
        </View>
      )}

      <View style={shared.ecRowBody}>
        <View style={[shared.ecRowTime, { paddingRight: menuInset ? MENU_INSET : 0 }]}>
          {hosted && <HostedBadge />}
          <TimePill label={m.time} testID="event-card-time" />
        </View>

        <Text style={shared.ecRowTitle}>{event.title}</Text>
        {club && event.clubs ? <Text style={shared.ecRowClub} testID="event-card-club">{event.clubs.name}</Text> : null}

        {event.location && (
          <View style={shared.ecRowLocation}>
            <Ionicons name="location-outline" size={11} color={theme.colors.subtext} />
            <Text style={shared.ecRowLocationText}>
              {event.location}{distance ? ` · ${distance}` : ''}{m.surfaceLabel ? ` · ${m.surfaceLabel}` : ''}
            </Text>
          </View>
        )}

        <FriendsGoingLine going={friendsGoing} />

        {/* Who's going, spots left, RSVP */}
        <View style={[shared.ecRowPeople, wraps.row]}>
          <AttendeeStack previews={m.previews} overflow={m.overflow} variant="row" />
          <View style={[shared.ecRowCapacity, wraps.words]}>
            <Text style={shared.ecRowCountText} testID={m.ended ? 'event-card-ended' : undefined}>
              {m.ended ? endedLine(m, !!currentUserId && event.created_by === currentUserId) : spotsText(m, event.max_attendees)}
            </Text>
          </View>
          {onRsvp && !m.ended && (
            <RsvpButton variant="row" isAttending={m.isAttending} awaiting={m.awaiting} loading={rsvpLoading} onToggle={() => void rsvp(m.isAttending)} />
          )}
        </View>
      </View>
    </TouchableOpacity>
  )
}

export const RowEventCard = memo(RowEventCardInner) as typeof RowEventCardInner
