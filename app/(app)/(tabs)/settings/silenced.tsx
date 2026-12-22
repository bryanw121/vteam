import React, { useCallback } from 'react'
import { Image, Pressable, ScrollView, View } from 'react-native'
import { Text, useWrappingRow } from '../../../../components/ui/Text'
import { RefreshControl } from '../../../../components/RefreshControl'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useFocusEffect } from 'expo-router'
import { useNeedsConnection } from '../../../../hooks/useNeedsConnection'
import { ScreenState } from '../../../../components/ui'
import { SILENCED_LOAD_ERROR } from '../../../../constants/copy'
import { NeedsConnectionNote } from '../../../../components/ui/NeedsConnectionNote'
import { useSilencedUsers } from '../../../../hooks/useSilencedUsers'
import { shared, theme } from '../../../../constants'
import { profileAvatarSmallUri, profileDisplayName } from '../../../../utils'
import { hitV } from '../../../../utils/hitArea'

/** 44-pt tap target around the Unblock pill, drawn about 31 pt tall. */
const UNBLOCK_HIT = hitV(31)

/** "Unknown" for a missing profile; otherwise the shared member display name. */
function displayName(p: { first_name: string | null; last_name: string | null; username: string } | null) {
  if (!p) return 'Unknown'
  return profileDisplayName(p)
}

export default function SilencedPeopleScreen() {
  const { entries, loading, failed, refresh, unsilenceUser } = useSilencedUsers()
  const offline = useNeedsConnection()
  // Unblock drops under the person when big text leaves no room beside them (#605).
  const wraps = useWrappingRow(100, 44 + theme.spacing.md)
  const [refreshing, setRefreshing] = React.useState(false)

  useFocusEffect(
    useCallback(() => {
      void refresh()
    }, [refresh]),
  )

  async function onRefresh() {
    setRefreshing(true)
    await refresh()
    setRefreshing(false)
  }

  return (
    <View style={shared.screen}>
      <ScrollView
        contentContainerStyle={[shared.scrollContentSubpage, { paddingBottom: 32 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={theme.colors.primary} />
        }
      >
        <Text style={[shared.caption, { marginBottom: theme.spacing.md }]}>
          These people can't message you or send you friend requests, and you don't see their messages, comments or posts.
        </Text>

        <ScreenState loading={loading} ready={!loading && !failed} error={failed ? SILENCED_LOAD_ERROR : null} onRetry={() => void refresh()}>
        {entries.length === 0 ? (
          <View style={[shared.card, { alignItems: 'center', paddingVertical: theme.spacing.xl, gap: theme.spacing.sm }]}>
            <Ionicons name="eye-outline" size={40} color={theme.colors.subtext} />
            <Text style={[shared.body, { textAlign: 'center', color: theme.colors.subtext }]}>
              No one blocked. Long-press a message (or use the ⋮ menu) → Block user, or block from someone's profile.
            </Text>
          </View>
        ) : (
          <>
          <NeedsConnectionNote style={{ marginBottom: theme.spacing.sm }} />
          <View style={[shared.card, { padding: 0, overflow: 'hidden' }]}>
            {entries.map((row, idx) => {
              const p = row.profiles
              const uri = profileAvatarSmallUri(p?.avatar_url ?? null)
              const last = idx === entries.length - 1
              return (
                <View
                  key={row.silenced_user_id}
                  style={[{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: theme.spacing.md,
                    paddingVertical: theme.spacing.md,
                    gap: theme.spacing.md,
                    borderBottomWidth: last ? 0 : 1,
                    borderBottomColor: theme.colors.border,
                  }, wraps.row]}
                >
                  <View style={[{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, minWidth: 0 }, wraps.words]}>
                    <View style={{
                      width: 44, height: 44, borderRadius: 22,
                      backgroundColor: theme.colors.border,
                      overflow: 'hidden',
                      alignItems: 'center', justifyContent: 'center',
                    }}>
                      {uri ? (
                        <Image source={{ uri }} style={{ width: 44, height: 44 }} />
                      ) : (
                        <Ionicons name="person" size={22} color={theme.colors.subtext} />
                      )}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: theme.font.size.md, fontWeight: theme.font.weight.semibold, color: theme.colors.text }}>
                        {displayName(p)}
                      </Text>
                      {p?.username ? (
                        <Text style={{ fontSize: theme.font.size.sm, color: theme.colors.subtext }}>
                          @{p.username}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <Pressable
                    onPress={() => { void unsilenceUser(row.silenced_user_id) }}
                    disabled={offline}
                    accessibilityRole="button"
                    testID="unblock"
                    style={({ pressed }) => [UNBLOCK_HIT, { marginLeft: 'auto', opacity: offline ? 0.5 : pressed ? 0.75 : 1 }]}
                  >
                    <View style={{
                      paddingVertical: theme.spacing.sm,
                      paddingHorizontal: theme.spacing.md,
                      borderRadius: theme.radius.md,
                      backgroundColor: theme.colors.primary + '18',
                    }}>
                      <Text style={{ fontSize: theme.font.size.sm, fontWeight: theme.font.weight.semibold, color: theme.colors.primaryText }}>
                        Unblock
                      </Text>
                    </View>
                  </Pressable>
                </View>
              )
            })}
          </View>
          </>
        )}
        </ScreenState>
      </ScrollView>
    </View>
  )
}
