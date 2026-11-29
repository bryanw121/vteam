import React, { memo, useMemo, useState } from 'react'
import { View, ScrollView, Pressable, StyleSheet } from 'react-native'
import { Text } from './ui/Text'
import { theme } from '../constants'
import { FEED_FILTER_COPY } from '../constants/copy'
import { parseEventDate } from '../utils'
import { isTournamentTag } from '../utils/eventCardModel'
import { MY_EVENTS_RAIL_CAP } from '../hooks/useMyUpcomingEvents'
import { MyEventStatus, MyUpcomingEvent } from '../types'
import { formatDate, formatTime } from '../utils/dateFormat'

/**
 * "You're signed up" — a pinned rail of the events the viewer is committed to,
 * above the date feed (#423 Party invite card style: cover-coloured time band,
 * normal-case heading and status pill).
 */

type StatusStyle = { label: string; tint: string; bg: string }

function statusStyle(status: MyEventStatus, waitlistPosition: number | null): StatusStyle {
  switch (status) {
    case 'hosting':
      return { label: 'Hosting', tint: theme.colors.primaryText, bg: theme.colors.primarySoft }
    case 'attending':
      return { label: 'Going', tint: theme.colors.cool, bg: theme.colors.background }
    case 'waitlisted':
      return {
        label: waitlistPosition !== null ? `Waitlist #${waitlistPosition}` : 'Waitlist',
        tint: theme.colors.warning,
        bg: theme.colors.background,
      }
    case 'requested':
      return { label: 'Pending', tint: theme.colors.subtext, bg: theme.colors.background }
  }
}

/** "Tonight · 7:00 PM" / "Tomorrow · 7:00 PM" / "Sat, Aug 16 · 7:00 PM" / "Now · ends 9:00 PM". */
export function railTimeLabel(iso: string, durationMinutes: number, nowMs: number): string {
  const start = parseEventDate(iso)
  const startMs = start.getTime()
  const time = formatTime(start, { hour: 'numeric', minute: '2-digit' })

  if (startMs <= nowMs) {
    const end = new Date(startMs + (durationMinutes ?? 0) * 60_000)
    return `Now · ends ${formatTime(end, { hour: 'numeric', minute: '2-digit' })}`
  }

  const now = new Date(nowMs)
  const sameDay =
    start.getFullYear() === now.getFullYear() &&
    start.getMonth() === now.getMonth() &&
    start.getDate() === now.getDate()
  if (sameDay) return `Tonight · ${time}`

  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const isTomorrow =
    start.getFullYear() === tomorrow.getFullYear() &&
    start.getMonth() === tomorrow.getMonth() &&
    start.getDate() === tomorrow.getDate()
  if (isTomorrow) return `Tomorrow · ${time}`

  return `${formatDate(start, { weekday: 'short', month: 'short', day: 'numeric' })} · ${time}`
}

type CardProps = {
  item: MyUpcomingEvent
  nowMs: number
  onPress: (eventId: string) => void
}

const RailCard = memo(function RailCard({ item, nowMs, onPress }: CardProps) {
  const s = statusStyle(item.status, item.waitlistPosition)
  const { event } = item
  const tags = event.event_tags?.map(et => et.tags) ?? []
  const isTournament = event._isTournament || isTournamentTag(tags)
  const bandBg = isTournament ? theme.colors.coverTournament : theme.colors.coverOpen

  return (
    <Pressable
      testID={`my-event-card-${event.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${s.label}`}
      onPress={() => onPress(event.id)}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.78 }]}
    >
      <View style={[styles.band, { backgroundColor: bandBg }]}>
        <Text style={styles.when} numberOfLines={1}>
          {railTimeLabel(event.event_date, event.duration_minutes ?? 0, nowMs)}
        </Text>
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.title} numberOfLines={1}>{event.title}</Text>
        {!!event.location && (
          <Text style={styles.location} numberOfLines={1}>{event.location}</Text>
        )}
        <View style={styles.pillRow}>
          <View style={[styles.pill, { backgroundColor: s.bg, borderColor: s.tint }]}>
            <Text style={[styles.pillText, { color: s.tint }]} numberOfLines={1}>{s.label}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  )
})

export type MyEventsRailProps = {
  items: MyUpcomingEvent[]
  onPressEvent: (eventId: string) => void
  /** Pinned by tests; defaults to wall-clock. */
  nowMs?: number
}

export const MyEventsRail = memo(function MyEventsRail({
  items,
  onPressEvent,
  nowMs,
}: MyEventsRailProps) {
  const now = nowMs ?? Date.now()
  const [expanded, setExpanded] = useState(false)
  const capped = items.length > MY_EVENTS_RAIL_CAP
  const visible = useMemo(() => (expanded ? items : items.slice(0, MY_EVENTS_RAIL_CAP)), [items, expanded])

  if (items.length === 0) return null

  return (
    <View testID="my-events-rail" style={styles.wrap}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerLabel}>{FEED_FILTER_COPY.signedUpTitle} · {items.length}</Text>
        </View>
        {capped && (
          <Pressable
            testID="my-events-see-all"
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Show fewer events you\'re signed up for' : 'See all events you\'re signed up for'}
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(e => !e)}
            hitSlop={12}
            style={styles.seeAll}
          >
            <Text style={styles.seeAllText}>{expanded ? 'Show less' : 'See all'}</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {visible.map(item => (
          <RailCard key={item.event.id} item={item} nowMs={now} onPress={onPressEvent} />
        ))}
      </ScrollView>
    </View>
  )
})

const CARD_WIDTH = 196

const styles = StyleSheet.create({
  wrap: {
    marginBottom: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.xs,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs + 2 },
  headerLabel: {
    fontFamily: theme.fonts.displaySemiBold,
    fontSize: theme.font.size.md,
    color: theme.colors.text,
  },
  seeAll: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  seeAllText: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.sm,
    color: theme.colors.primaryText,
  },
  scrollContent: { gap: theme.spacing.sm, paddingRight: theme.spacing.xs },
  card: {
    width: CARD_WIDTH,
    minHeight: 44,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.card,
    ...theme.shadow.card,
    overflow: 'hidden',
  },
  band: {
    height: 34,
    paddingHorizontal: theme.spacing.sm + 2,
    justifyContent: 'center',
  },
  when: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    color: theme.colors.white,
  },
  cardBody: { padding: theme.spacing.sm + 2, gap: 3 },
  title: {
    fontFamily: theme.fonts.displaySemiBold,
    fontSize: theme.font.size.md,
    lineHeight: 18,
    color: theme.colors.text,
  },
  location: {
    fontFamily: theme.fonts.body,
    fontSize: theme.font.size.sm,
    color: theme.colors.subtext,
  },
  pillRow: { flexDirection: 'row', marginTop: theme.spacing.xs },
  pill: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
    borderRadius: theme.radius.full,
    borderWidth: 1,
  },
  pillText: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
  },
})
