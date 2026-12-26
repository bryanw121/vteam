import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { RefreshControl } from '../../../../../components/RefreshControl'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { DocScrollView } from '../../../../../components/DocScrollView'
import { toast } from '../../../../../lib/toast'
import { SignInPrompt } from '../../../../../components/SignInPrompt'
import { ScreenState } from '../../../../../components/ui'
import { EditProfilePill, PROFILE_HERO_AVATAR, ProfileHero } from '../../../../../components/profile/ProfileHero'
import { AvatarUploader } from '../../../../../components/profile/AvatarUploader'
import { ProfileMenu, SignOutRow } from '../../../../../components/profile/ProfileMenu'
import { useMyCredits } from '../../../../../hooks/useMyCredits'
import { useTour } from '../../../../../contexts/tour'
import { EditProfileForm } from '../../../../../components/profile/EditProfileFormSlot'
import { TrophyCase } from '../../../../../components/profile/TrophyCase'
import { useUserTrophies } from '../../../../../hooks/useUserTrophies'
import { useAvatarUploader } from '../../../../../components/profile/useAvatarUploader'
import { BREAKPOINTS, DESKTOP, PROFILE_TAB_INDEX, shared, theme } from '../../../../../constants'
import { windowCentredColumn } from '../../../../../utils/desktopColumn'
import { useIsNarrowWeb } from '../../../../../hooks/useIsNarrowWeb'
import { useSession } from '../../../../../contexts/session'
import { useTabsActive, useTabsShell } from '../../../../../contexts/tabs'
import { badgesKey, useBadges } from '../../../../../hooks/useBadges'
import {
  myCheersCountKey,
  myProfileKey,
  useMyCheersCount,
  useMyProfile,
} from '../../../../../hooks/useMyProfile'
import { useFocusRefetch } from '../../../../../lib/query'
import { useFriends } from '../../../../../hooks/useFriends'
import { useSilencedUsers } from '../../../../../hooks/useSilencedUsers'
import { visibleIncoming } from '../../../../../utils/friends'
import { pointsBalanceKey, usePointsBalance } from '../../../../../hooks/usePoints'
import { routes } from '../../../../../utils/routes'
import { useIsAdmin } from '../../../../../hooks/useAdminMetrics'
import type { Profile, ProfilePatch, UserBadge } from '../../../../../types'
import { useUrlParam } from '../../../../../hooks/useUrlParam'
import { VIEW } from '../../../../../utils/urlViews'
import { TAP_MIN } from '../../../../../utils/hitArea'
import { ShareLinkButton } from '../../../../../components/ShareLinkButton'
import { APP_NAME } from '../../../../../constants/copy'

/** Close editor is a 22-pt icon on the left gutter: grow it up, down and right only, so it stays on the gutter (#670). */
const CLOSE_PAD = (TAP_MIN - 22) / 2
const CLOSE_HIT = { paddingVertical: CLOSE_PAD, marginVertical: -CLOSE_PAD, paddingRight: TAP_MIN - 22, marginRight: -(TAP_MIN - 22) }

type Props = {
  profile: Profile
  totalCheers: number
  totalPoints: number
  badges: UserBadge[]
  saving: boolean
  updateProfile: (patch: ProfilePatch) => Promise<boolean>
  setDisplaySlot: ReturnType<typeof useBadges>['setDisplaySlot']
  checkBadges: ReturnType<typeof useBadges>['checkBadges']
  refreshing: boolean
  onRefresh: () => void
  /** Show the Admin metrics row (the server still checks every read). */
  isAdmin: boolean
}

/** The loaded Profile tab: hero card, then either the settings menu or the edit form. */
function MyProfileBody({ profile, totalCheers, totalPoints, badges, saving, updateProfile, setDisplaySlot, checkBadges, refreshing, onRefresh, isAdmin }: Props) {
  const router = useRouter()
  const tour = useTour()
  const { data: friends } = useFriends()
  const { silencedUserIds } = useSilencedUsers()
  const trophies = useUserTrophies(profile.id)
  const { activeTabIndex } = useTabsActive()
  const credits = useMyCredits({ enabled: activeTabIndex === PROFILE_TAB_INDEX })
  const { setTabBarHidden, tabBarHeight, docScrollActive } = useTabsShell()
  // Wide web: one centred column, hero centred (Dec 5 2026, Bryan: the trophies-beside-menu split looked uneven).
  const wide = Platform.OS === 'web' && !useIsNarrowWeb(BREAKPOINTS.sidebar)
  // Centred on the window, not beside the left rail (the layout shows the rail from BREAKPOINTS.leftRail).
  const railShown = Platform.OS === 'web' && !useIsNarrowWeb(BREAKPOINTS.leftRail)
  const lastScrollY = useRef(0)
  // The editor is in the URL (`/profile?edit=1`) so a refresh keeps it open and nudges can link to it.
  const [editing, setEditing] = useUrlParam('edit', VIEW.profile.edit, { tab: 'profile' })
  const section: 'menu' | 'edit' = editing ? 'edit' : 'menu'
  const setSection = (next: 'menu' | 'edit') => setEditing(next === 'edit')
  const showToast = useCallback((message: string) => { toast.show({ message, variant: 'error' }) }, [])
  const onAvatarSaved = useCallback((updated: Profile) => { void checkBadges(updated, true) }, [checkBadges])
  const uploader = useAvatarUploader({ profile, updateProfile, onSaved: onAvatarSaved, onToast: showToast })

  // Hide the tab bar while editing, and keep it hidden while the page scrolls (#791).
  useEffect(() => {
    setTabBarHidden(section === 'edit', { hold: true })
    return () => { if (section === 'edit') setTabBarHidden(false) }
  }, [section, setTabBarHidden])

  const handleScroll = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    if (Platform.OS !== 'web') return
    if (section === 'edit') return
    const y = e.nativeEvent.contentOffset.y
    const diff = y - lastScrollY.current
    lastScrollY.current = y
    if (y <= 60) { setTabBarHidden(false); return }
    if (Math.abs(diff) > 5) setTabBarHidden(diff > 0)
  }, [section, setTabBarHidden])

  async function handleSave(patch: ProfilePatch) {
    const saved = await updateProfile(patch)
    if (!saved) {
      toast.error("Couldn't save your profile")
      return
    }
    void checkBadges({ ...profile, ...patch }, true)
    toast.show({ message: 'Your profile was updated.', variant: 'success' })
    setSection('menu')
  }

  const displayedBadges = [1, 2, 3]
    .map(slot => badges.find(b => b.display_order === slot))
    .filter((b): b is UserBadge => !!b)

  return (
    <View style={[shared.screen, { position: 'relative' }, docScrollActive && ({ flex: undefined } as object)]}>
      <DocScrollView
        docScroll={docScrollActive}
        memoryKey={`tab:profile:${section}`}
        contentContainerStyle={[shared.scrollContent, wide && windowCentredColumn(DESKTOP.profileColumn, railShown, theme.spacing.lg), { paddingBottom: tabBarHeight + 32 }]}
        onScroll={handleScroll}
        scrollEventThrottle={100}
        automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />}
      >
        {section === 'edit' && (
          <View style={{ alignItems: 'flex-start', marginBottom: theme.spacing.sm }}>
            <Pressable onPress={() => setSection('menu')} style={CLOSE_HIT} accessibilityRole="button" accessibilityLabel="Close editor">
              <Ionicons name="close" size={22} color={theme.colors.subtext} />
            </Pressable>
          </View>
        )}

        {section === 'edit' ? (
          <View style={{ alignItems: 'center', gap: theme.spacing.xs }}>
            <AvatarUploader profile={profile} uploader={uploader} editMode />
          </View>
        ) : (
          <ProfileHero
            profile={profile}
            avatar={<AvatarUploader profile={profile} uploader={uploader} editMode={false} size={PROFILE_HERO_AVATAR} />}
            actions={<EditProfilePill onPress={() => setSection('edit')} />}
            trailing={
              // /profile opens the viewer's own profile, so share the public one.
              <ShareLinkButton
                path={routes.profileOf(profile.id)}
                title={`${[profile.first_name, profile.last_name].filter(Boolean).join(' ') || 'My profile'} on ${APP_NAME}`}
                screen="profile"
                testID="profile-share-button"
              />
            }
            totalCheers={totalCheers}
            totalPoints={totalPoints}
            trophyCount={trophies.data?.length ?? 0}
            displayedBadges={displayedBadges}
            centered={wide}
          />
        )}

        {section === 'menu' ? (
          <>
            <TrophyCase trophies={trophies.data ?? []} own />
            <ProfileMenu
              onOpen={s => router.push(routes.settings(s))}
              onTakeTour={() => tour.start('intro', 'profile_menu')}
              onOpenTerms={() => router.push(routes.terms())}
              onOpenPrivacy={() => router.push(routes.privacy())}
              friendRequestCount={visibleIncoming(friends.incoming, silencedUserIds).length}
              showAdmin={isAdmin}
              creditCount={credits.reduce((n, c) => n + c.spots, 0)}
            />
            <SignOutRow />
          </>
        ) : (
          <EditProfileForm
            profile={profile}
            badges={badges}
            saving={saving}
            onSave={patch => void handleSave(patch)}
            onSetBorder={border => void updateProfile({ selected_border: border })}
            onSetBadgeSlot={(type, slot, tier) => void setDisplaySlot(type, slot, tier)}
          />
        )}
      </DocScrollView>
    </View>
  )
}

/** Owns the data: profile, cheers count and badges, fetched only while this tab is the active one. */
function MyProfileSignedIn() {
  const { userId } = useSession()
  const { activeTabIndex } = useTabsActive()
  const isActive = activeTabIndex === PROFILE_TAB_INDEX
  const [refreshing, setRefreshing] = useState(false)

  const me = useMyProfile({ enabled: isActive })
  const cheers = useMyCheersCount({ enabled: isActive })
  const points = usePointsBalance(userId, { enabled: isActive })
  const { badges, checkBadges, fetchBadges, setDisplaySlot } = useBadges({ enabled: isActive })
  const { isAdmin } = useIsAdmin({ enabled: isActive })

  // Refetch on focus / foreground only while visible, and only when stale.
  useFocusRefetch(isActive && userId ? myProfileKey(userId) : null)
  useFocusRefetch(isActive && userId ? myCheersCountKey(userId) : null)
  useFocusRefetch(isActive && userId ? pointsBalanceKey(userId) : null)
  useFocusRefetch(isActive && userId ? badgesKey(userId) : null)

  // Award any newly earned badges (throttled inside checkBadges).
  const profile = me.profile
  useEffect(() => {
    if (isActive && profile) void checkBadges(profile)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run on tab activation / user change, not on every edit
  }, [isActive, profile?.id, checkBadges])

  async function handleRefresh() {
    setRefreshing(true)
    try {
      await Promise.all([me.refetch({ force: true }), cheers.refetch({ force: true }), points.refetch({ force: true }), fetchBadges(true)])
    } finally {
      setRefreshing(false)
    }
  }

  if (!profile) {
    return (
      <View style={shared.screen}>
        <ScreenState
          loading={me.isFetching || !me.error}
          error={me.error ? 'Could not load your profile. Check your connection and try again.' : null}
          onRetry={() => void me.refetch({ force: true })}
        />
      </View>
    )
  }

  return (
    <MyProfileBody
      profile={profile}
      totalCheers={cheers.data ?? 0}
      totalPoints={points.data ?? 0}
      badges={badges}
      saving={me.isSaving}
      updateProfile={me.updateProfile}
      setDisplaySlot={setDisplaySlot}
      checkBadges={checkBadges}
      refreshing={refreshing}
      onRefresh={() => void handleRefresh()}
      isAdmin={isAdmin}
    />
  )
}

/** Guests see a sign-in prompt; the signed-in screen (and its data hooks) only mounts with a session. */
export default function MyProfile() {
  const { userId, loading } = useSession()
  const tour = useTour()
  if (loading) return null
  if (!userId) {
    return (
      <SignInPrompt
        icon="person-circle-outline"
        title="Your volleyball profile"
        body="Sign in or sign up to track the games you play, your cheers and your badges."
        extra={{ label: 'Take the tour', onPress: () => tour.start('intro', 'profile_menu'), testID: 'take-tour' }}
      />
    )
  }
  return <MyProfileSignedIn />
}
