import React, { useEffect, useRef, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Text } from '../ui/Text'
import { FriendRow } from './FriendRow'
import { FriendButton } from './FriendButton'
import { toast } from '../../lib/toast'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { FRIEND_COPY, shared, theme } from '../../constants'
import { usePlayedWith } from '../../hooks/usePlayedWith'
import { playedWithCaption, visiblePlayedWith } from '../../utils/playedWith'
import { routes } from '../../utils/routes'
import type { PlayedWithCardProps } from '../../types'
import { openPage } from '../../lib/openPage'

/**
 * People you played with, each with Add friend (#442): under "Your game" on a finished game's
 * recap, and at the top of Settings → Friends. Draws nothing when nobody qualifies (and for guests,
 * who make no request).
 */
export function PlayedWithCard({ eventId, surface, initial }: PlayedWithCardProps) {
  const router = useRouter()
  const { rows } = usePlayedWith(eventId)
  const [expanded, setExpanded] = useState(false)
  const reported = useRef(false)

  useEffect(() => {
    if (!rows.length || reported.current) return
    reported.current = true
    track(ANALYTICS_EVENTS.playedWithShown, { surface, count: rows.length })
  }, [rows.length, surface])

  if (!rows.length) return null
  const shown = visiblePlayedWith(rows, initial, expanded)
  const title = surface === 'recap' ? FRIEND_COPY.playedWithRecap : FRIEND_COPY.playedWithRecent
  return (
    <View style={{ marginBottom: theme.spacing.md }} testID={`played-with-${surface}`}>
      <Text style={surface === 'recap' ? [shared.subheading, { marginBottom: theme.spacing.sm }] : shared.subpageSectionTitle} accessibilityRole="header">{title}</Text>
      <View style={[shared.card, { padding: 0, overflow: 'hidden' }]}>
        {shown.map((r, i) => (
          <FriendRow
            key={r.user_id}
            profile={r}
            caption={playedWithCaption(r)}
            onPress={() => openPage(router, routes.profileOf(r.user_id))}
            last={i === shown.length - 1 && (expanded || rows.length <= initial)}
            testID="played-with-row"
          >
            <FriendButton
              userId={r.user_id}
              profile={r}
              compact
              from={surface}
              onMessage={(message, variant) => toast.show({ message, variant })}
            />
          </FriendRow>
        ))}
        {!expanded && rows.length > initial ? (
          <TouchableOpacity
            onPress={() => setExpanded(true)}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.spacing.md }}
            accessibilityRole="button"
            testID="played-with-see-all"
          >
            <Text style={shared.emptyStateAction}>See all {rows.length}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  )
}
