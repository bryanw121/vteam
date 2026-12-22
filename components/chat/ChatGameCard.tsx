import React from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { TimePill } from '../ui/TimePill'
import { theme, SURFACE_LABELS } from '../../constants'
import { APP_NAME, NEEDS_CONNECTION_COPY } from '../../constants/copy'
import { routes } from '../../utils/routes'
import { cityDate, cityTime } from '../../utils/cityTime'
import { parseEventDate } from '../../utils/eventDate'
import { chatGameAction, chatGameSpots } from '../../utils/chatGame'
import { useChatGame } from '../../hooks/chat/useChatGame'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { useRequireSignIn } from '../../hooks/useRequireSignIn'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { useSession } from '../../contexts/session'
import type { Surface } from '../../types'
import { openPage } from '../../lib/openPage'

type Props = {
  eventId: string
  /** The message's text: shown if the game is gone. */
  fallbackText: string | null
}

const WIDTH = 264

/**
 * A game sent in chat (Dec 8 2026): the cover, when, where, how full, and one button. Join signs
 * the reader up from the chat when the game is free and open; anything else opens the game page.
 */
export function ChatGameCard({ eventId, fallbackText }: Props) {
  const router = useRouter()
  const { userId } = useSession()
  const requireSignIn = useRequireSignIn()
  const offline = useNeedsConnection()
  const { game, isLoading, join, joining } = useChatGame(eventId)

  if (!game) {
    if (isLoading) return <View style={[styles.card, styles.loading]} testID="chat-game-loading" accessibilityLabel="Loading game" />
    return <Text style={styles.gone}>{fallbackText ? `${fallbackText}\n` : ''}This game was removed.</Text>
  }

  const action = chatGameAction(game, userId)
  const waits = offline && action.kind === 'join'
  const start = parseEventDate(game.event_date)
  const when = `${cityDate(start)} · ${cityTime(start)}`
  const surface = game.surface ? SURFACE_LABELS[game.surface as Surface] : null
  const full = game.max_attendees ? Math.min(1, game.attending / game.max_attendees) : 0
  const dimmed = action.kind === 'cancelled' || action.kind === 'over'

  function open(label: string) {
    track(ANALYTICS_EVENTS.chatGameOpened, { label })
    openPage(router, routes.event(eventId))
  }

  function onButton() {
    if (action.kind === 'join') {
      if (!requireSignIn()) return
      void join()
      return
    }
    open(action.label)
  }

  const quiet = action.kind === 'going' || action.kind === 'waitlisted' || action.kind === 'requested' || action.kind === 'cancelled'

  return (
    <View style={[styles.card, dimmed && styles.dimmed]} testID="chat-game-card">
      <Pressable onPress={() => open('cover')} accessibilityRole="link" accessibilityLabel={`${game.title}, ${when}`} style={styles.cover}>
        <Text style={styles.coverKind}>{surface ? `Hosted on ${APP_NAME} · ${surface}` : `Hosted on ${APP_NAME}`}</Text>
        <Text style={styles.coverTitle}>{game.title}</Text>
      </Pressable>
      <View style={styles.body}>
        <TimePill label={when} />
        {game.location ? (
          <View style={styles.line}>
            <Ionicons name="location-outline" size={14} color={theme.colors.subtext} />
            <Text style={styles.place}>{game.location}</Text>
          </View>
        ) : null}
        {!dimmed && (
          <View style={styles.line}>
            <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.round(full * 100)}%` }]} /></View>
            <Text style={styles.spots}>{chatGameSpots(game)}</Text>
          </View>
        )}
        <View style={styles.buttons}>
          {quiet ? (
            <View style={styles.status} testID="chat-game-status">
              {action.kind === 'going' ? <Ionicons name="checkmark-circle" size={16} color={theme.colors.success} /> : null}
              <Text style={[styles.statusText, action.kind === 'going' && { color: theme.colors.success }]}>{action.label}</Text>
            </View>
          ) : (
            <Pressable
              onPress={onButton}
              disabled={joining || waits}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              testID="chat-game-action"
              style={({ pressed }) => [styles.primary, (pressed || joining) && { opacity: 0.8 }, waits && { opacity: 0.5 }]}
            >
              <Text style={styles.primaryText}>{waits ? NEEDS_CONNECTION_COPY.action : joining ? 'Joining…' : action.label}</Text>
            </Pressable>
          )}
          <Pressable onPress={() => open('details')} accessibilityRole="link" accessibilityLabel="Game details" style={styles.secondary} testID="chat-game-details">
            <Text style={styles.secondaryText}>Details</Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { width: WIDTH, maxWidth: '100%', backgroundColor: theme.colors.card, borderRadius: 20, overflow: 'hidden' },
  loading: { minHeight: 210 },
  dimmed: { opacity: 0.7 },
  gone: { fontSize: theme.font.size.md, color: theme.colors.subtext, paddingHorizontal: 12, paddingVertical: 8, fontStyle: 'italic' },
  cover: { backgroundColor: theme.colors.coverOpen, paddingHorizontal: 16, paddingVertical: 14, gap: 2 },
  coverKind: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.white },
  coverTitle: { fontFamily: theme.fonts.display, fontSize: theme.font.size.lg, color: theme.colors.white, lineHeight: 22 },
  body: { padding: 14, gap: 9 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  place: { flex: 1, fontSize: theme.font.size.md, color: theme.colors.subtext },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: theme.colors.borderSoft, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: theme.colors.success },
  spots: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.success },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  primary: { flex: 1, minHeight: 44, borderRadius: theme.radius.full, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  primaryText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.white, textAlign: 'center' },
  status: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text },
  secondary: { minHeight: 44, borderRadius: theme.radius.full, backgroundColor: theme.colors.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  secondaryText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text },
})
