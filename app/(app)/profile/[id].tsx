import { useState } from 'react'
import { Platform, View, ScrollView, TouchableOpacity } from 'react-native'
import { Text } from '../../../components/ui/Text'
import { RefreshControl } from '../../../components/RefreshControl'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useLocalSearchParams, useRouter, Stack } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BREAKPOINTS, DESKTOP, shared, theme } from '../../../constants'
import { BLOCK_COPY } from '../../../constants/copy'
import { ProfileAvatar } from '../../../components/ProfileAvatar'
import { toast } from '../../../lib/toast'
import { userProfileKey, useUserProfile } from '../../../hooks/useUserProfile'
import { useFocusRefetch } from '../../../lib/query'
import { ScreenState, useConfirmDialog } from '../../../components/ui'
import { BackButton } from '../../../components/ui'
import { PROFILE_LOAD_ERROR } from '../../../constants/copy'
import { routes } from '../../../utils/routes'
import { useSilencedUsers } from '../../../hooks/useSilencedUsers'
import { useOpenDm } from '../../../hooks/useOpenDm'
import { useNeedsConnection } from '../../../hooks/useNeedsConnection'
import { FriendButton } from '../../../components/profile/FriendButton'
import { useFriendButton } from '../../../hooks/useFriendButton'
import { useUserTrophies } from '../../../hooks/useUserTrophies'
import { TrophyCase } from '../../../components/profile/TrophyCase'
import { PROFILE_HERO_AVATAR, ProfileHero } from '../../../components/profile/ProfileHero'
import { usePointsBalance } from '../../../hooks/usePoints'
import { ReportSheet } from '../../../components/ReportSheet'
import { useReportSheet } from '../../../hooks/useReportUser'
import { useRequireSignIn } from '../../../hooks/useRequireSignIn'
import { profileFullName } from '../../../utils'
import { navigateBack } from '../../../lib/backNav'
import { APP_NAME } from '../../../constants/copy'
import { windowCentredColumn } from '../../../utils/desktopColumn'
import { useIsNarrowWeb } from '../../../hooks/useIsNarrowWeb'

export default function UserProfileDetail() {
  const reportSending = useReportSheet()
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  // Wide web: one centred column, hero centred, like your own Profile (Dec 5 2026).
  const wide = Platform.OS === 'web' && !useIsNarrowWeb()
  // Centred on the window, not beside the left rail (the layout shows the rail from BREAKPOINTS.leftRail).
  const railShown = Platform.OS === 'web' && !useIsNarrowWeb(BREAKPOINTS.leftRail)

  const profileQuery = useUserProfile(id)
  // undefined = not loaded yet; null = no such player.
  const data = profileQuery.data
  const profile = data?.profile ?? null
  const avatarUri = data?.avatarUri ?? null
  const totalCheers = data?.totalCheers ?? 0
  const displayBadges = data?.displayBadges ?? []
  const trophies = useUserTrophies(id ?? null)
  const [refreshing, setRefreshing] = useState(false)
  const { silencedUserIds, silenceUser, unsilenceUser } = useSilencedUsers()
  const [reportOpen, setReportOpen] = useState(false)
  const requireSignIn = useRequireSignIn()
  const offline = useNeedsConnection()
  const points = usePointsBalance(id)
  useFocusRefetch(userProfileKey(id))

  async function handleRefresh() {
    setRefreshing(true)
    try {
      await Promise.all([profileQuery.refetch({ force: true }), points.refetch({ force: true })])
    } finally {
      setRefreshing(false)
    }
  }

  function goBack() {
    navigateBack(router, routes.events())
  }

  function showToast(message: string, variant: 'error' | 'success' | 'info' = 'info') {
    toast.show({ message, variant })
  }

  const { openDm } = useOpenDm()
  const openDM = () => { void openDm(id) }

  const isSilenced = silencedUserIds.has(id)

  const silenceConfirm = useConfirmDialog('silence-dialog')
  function handleSilenceToggle() {
    if (isSilenced) {
      void unsilenceUser(id)
      showToast(`${displayName || 'Player'} is unblocked.`, 'success')
      return
    }

    silenceConfirm.ask({
      title: `Block ${displayName || 'this player'}?`,
      body: BLOCK_COPY.body,
      confirmLabel: BLOCK_COPY.confirm,
      onConfirm: () => {
        void silenceUser(id)
        showToast(`${displayName || 'Player'} is blocked.`, 'success')
      },
    })
  }

  function handleReportPlayer() {
    if (!requireSignIn()) return
    setReportOpen(true)
  }

  const displayName = profile ? profileFullName(profile) : ''

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Nav bar */}
      <View style={{
        flexDirection: 'row', alignItems: 'center',
        paddingTop: insets.top + theme.spacing.sm,
        paddingBottom: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
        backgroundColor: theme.colors.background,
      }}>
        <BackButton onPress={goBack} />
        <TouchableOpacity onPress={openDM} disabled={offline} style={{ opacity: offline ? 0.5 : 1, marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="chatbubble-outline" size={18} color={theme.colors.primaryText} />
          <Text style={{ color: theme.colors.primaryText, fontSize: theme.font.size.sm, fontFamily: theme.fonts.bodySemiBold }}>Message</Text>
        </TouchableOpacity>
      </View>

      <ScreenState
        loading={profileQuery.isLoading}
        ready={data !== undefined}
        error={profileQuery.error ? PROFILE_LOAD_ERROR : null}
        onRetry={() => void profileQuery.refetch({ force: true })}
      >
      {!profile ? (
        <ScrollView
          style={shared.screen}
          contentContainerStyle={[shared.centered, { flexGrow: 1, paddingBottom: insets.bottom + 32 }]}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={theme.colors.primary} />
          }
        >
          <Text style={shared.errorText}>Profile not found</Text>
        </ScrollView>
      ) : (
        <ScrollView
          style={shared.screen}
          contentContainerStyle={[shared.scrollContent, wide && windowCentredColumn(DESKTOP.profileColumn, railShown, theme.spacing.lg), { paddingBottom: insets.bottom + 32 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={theme.colors.primary} />
          }
        >
          <ProfileHero
            profile={profile}
            avatar={<ProfileAvatar uri={avatarUri} border={profile.selected_border ?? null} size={PROFILE_HERO_AVATAR} />}
            actions={
              <View style={wide ? undefined : { flex: 1 }} testID="profile-friend-action">
                <FriendButton userId={id} profile={profile} onMessage={showToast} useFriendButton={useFriendButton} />
              </View>
            }
            totalCheers={totalCheers}
            totalPoints={points.data ?? 0}
            trophyCount={trophies.data?.length ?? 0}
            displayedBadges={displayBadges}
            testIdPrefix="user-profile"
            centered={wide}
          />

          {/* ── Trophy case ── */}
          <View style={{ marginTop: theme.spacing.sm }}>
            <TrophyCase trophies={trophies.data ?? []} />
          </View>

          {/* ── Profile actions ── */}
          <View style={{ marginTop: theme.spacing.lg }}>
            <Text style={{
              fontFamily: theme.fonts.display, fontWeight: '700',
              fontSize: theme.font.size.lg, color: theme.colors.text, marginBottom: theme.spacing.sm,
            }}>Profile actions</Text>

            <View style={[shared.card, { padding: 0, overflow: 'hidden', gap: 0 }]}>
              <TouchableOpacity
                onPress={handleSilenceToggle}
                disabled={offline}
                style={{
                  opacity: offline ? 0.5 : 1,
                  minHeight: 48,
                  paddingHorizontal: theme.spacing.md,
                  paddingVertical: theme.spacing.sm + 2,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.sm,
                  borderBottomWidth: 1,
                  borderBottomColor: theme.colors.border,
                }}
              >
                <Ionicons name={isSilenced ? 'person-add-outline' : 'ban-outline'} size={18} color={theme.colors.text} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text }}>
                    {isSilenced ? 'Unblock player' : 'Block player'}
                  </Text>
                  <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, color: theme.colors.subtext }}>
                    {isSilenced ? 'Let them message you again and see what they post.' : "They can't message you, and you won't see what they post."}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleReportPlayer}
                style={{
                  minHeight: 48,
                  paddingHorizontal: theme.spacing.md,
                  paddingVertical: theme.spacing.sm + 2,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.sm,
                }}
              >
                <Ionicons name="flag-outline" size={18} color={theme.colors.error} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.error }}>
                    Report player
                  </Text>
                  <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.xs, color: theme.colors.subtext }}>
                    Send a moderation report to {APP_NAME}.
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>

        </ScrollView>
      )}
      </ScreenState>
      {profile && id ? (
        <ReportSheet
          {...reportSending}
          visible={reportOpen}
          onDismiss={() => setReportOpen(false)}
          target={{ id, name: displayName || profile.username || 'Player' }}
          kind="profile"
          offerSilence={!isSilenced}
          onSilence={() => silenceUser(id)}
        />
      ) : null}
      {silenceConfirm.dialog}
    </View>
  )
}
