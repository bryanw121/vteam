import React, { useMemo, useState } from 'react'
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useLocalSearchParams, useRouter, Stack } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { RefreshControl } from '../../../components/RefreshControl'
import { DocScrollView } from '../../../components/DocScrollView'
import { ClubLocationCard } from '../../../components/ClubLocationCard'
import { ClubHero } from '../../../components/club/ClubHero'
import { ClubSummary } from '../../../components/club/ClubSummary'
import { ClubMembershipBar } from '../../../components/club/ClubMembershipBar'
import { ClubEditForm } from '../../../components/club/ClubEditForm'
import { ClubUpdates } from '../../../components/club/ClubUpdates'
import { ClubEvents, ClubMembersList } from '../../../components/club/ClubMembersList'
import { ConfirmDialog, ScreenState, useConfirmDialog } from '../../../components/ui'
import { Text } from '../../../components/ui/Text'
import { invalidate, queryKey, useFocusRefetch } from '../../../lib/query'
import { useSession } from '../../../contexts/session'
import { useRequireSignIn } from '../../../hooks/useRequireSignIn'
import { clubDetailKey, clubPostsKey, useClubDetail, useClubPosts } from '../../../hooks/useClub'
import { useNeedsConnection } from '../../../hooks/useNeedsConnection'
import { useClubPollActions } from '../../../hooks/useClubPollActions'
import { useClubPostCard } from '../../../hooks/club/useClubPostCard'
import { useClubPostComposer } from '../../../hooks/club/useClubPostComposer'
import { useHideBlocked } from '../../../hooks/useHideBlocked'
import { useClubGameAlerts, useClubMembership } from '../../../hooks/club/useClubMembership'
import { useClubEdit } from '../../../hooks/club/useClubEdit'
import { useClubMedia } from '../../../hooks/club/useClubMedia'
import { useClubStyle } from '../../../hooks/club/useClubStyle'
import { ClubStyleEditor } from '../../../components/club/ClubStyleEditor'
import { useDeleteClub } from '../../../hooks/club/useDeleteClub'
import { clubViewer } from '../../../hooks/club/rules'
import { memberNameLookup } from '../../../utils/clubForm'
import { profileDisplayName } from '../../../utils'
import { routes } from '../../../utils/routes'
import { shared, theme } from '../../../constants'
import { ReportSheet } from '../../../components/ReportSheet'
import { useReportSheet } from '../../../hooks/useReportUser'
import { navigateBack } from '../../../lib/backNav'

/**
 * A club's page. Composes the club hooks (`hooks/club/`) and sections
 * (`components/club/`); the pure rules are in `hooks/club/rules.ts` and `utils/clubForm.ts` (#305).
 */
export default function ClubDetailScreen() {
  const reportSending = useReportSheet()
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { userId } = useSession()
  const requireSignIn = useRequireSignIn()

  // Header + events and the updates feed are separate cache entries so their
  // requests overlap on a cold open; each refetches alone.
  const detail = useClubDetail(id)
  const postsQuery = useClubPosts(id)
  const { createPoll, creating: creatingPoll } = useClubPollActions(id)
  useFocusRefetch(clubDetailKey(id, userId))
  useFocusRefetch(userId ? clubPostsKey(id, userId) : null)
  const club = detail.data?.club ?? null
  const hideBlocked = useHideBlocked()
  const rawPosts = postsQuery.data?.posts
  const posts = useMemo(
    () => hideBlocked(rawPosts ?? [], p => p.created_by).map(p => ({ ...p, club_post_comments: hideBlocked(p.club_post_comments ?? [], c => c.user_id) })),
    [rawPosts, hideBlocked],
  )
  const likedPostIds = useMemo(() => new Set(postsQuery.data?.likedPostIds ?? []), [postsQuery.data])
  const [pullRefreshing, setPullRefreshing] = useState(false)

  // Offline the owner's tools go (#556); what's being edited stays, and its Save says why it waits.
  const offline = useNeedsConnection()
  const { owner, member, alertsOn } = clubViewer(club, userId)
  const memberName = useMemo(() => memberNameLookup(club, profileDisplayName), [club])

  function goBack() {
    navigateBack(router, routes.events())
  }

  /** The club changed (edit, new photo): refetch its page and the Clubs list. */
  function clubChanged() {
    invalidate(queryKey('club', id))
    invalidate('clubs')
  }

  const membership = useClubMembership(id)
  const alerts = useClubGameAlerts(id, club?.name)
  const edit = useClubEdit(club, clubChanged)
  const media = useClubMedia(club, clubChanged)
  const style = useClubStyle(club?.id ?? null, clubChanged)
  const [reportOpen, setReportOpen] = useState(false)
  const deletion = useDeleteClub(id, goBack)
  const refetchPosts = () => { void postsQuery.refetch({ force: true }) }

  async function refresh() {
    setPullRefreshing(true)
    try {
      await Promise.all([detail.refetch({ force: true }), postsQuery.refetch({ force: true })])
    } finally {
      setPullRefreshing(false)
    }
  }

  function join() {
    if (!club) return
    if (!userId) { requireSignIn(); return }
    void membership.mutate('join')
  }

  const leaveConfirm = useConfirmDialog('club-leave-dialog')
  function leave() {
    if (!userId || !club) return
    leaveConfirm.ask({
      title: 'Leave club?',
      body: `You'll stop seeing ${club.name}'s updates and game alerts. You can join again any time.`,
      confirmLabel: 'Leave',
      onConfirm: () => void membership.mutate('leave'),
    })
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Stack.Screen options={{ headerShown: false }} />

      {!club ? (
        <>
          <View style={{ paddingTop: Math.max(insets.top, theme.spacing.md) + theme.spacing.xs, paddingHorizontal: theme.spacing.md }}>
            <TouchableOpacity
              onPress={goBack}
              style={[shared.clubFloatingBtn, { backgroundColor: theme.colors.card }]}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Ionicons name="chevron-back" size={20} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
          <ScreenState
            loading={detail.isFetching || !detail.error}
            error={detail.error ? 'Could not load this club. Check your connection and try again.' : null}
            onRetry={() => void detail.refetch({ force: true })}
            empty={!!detail.data}
            emptyIcon="people-outline"
            emptyTitle="Club not found"
          />
        </>
      ) : (
        <DocScrollView
          docScroll={false}
          memoryKey={`club:${id}`}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={pullRefreshing} onRefresh={() => void refresh()} tintColor={theme.colors.primary} />}
        >
          <ClubHero
            club={club}
            coverUri={media.coverUri}
            avatarUri={media.avatarUri}
            topInset={insets.top}
            owner={owner && !offline}
            editing={edit.editing}
            uploading={media.uploading}
            onBack={goBack}
            onEdit={edit.start}
            onCancelEdit={edit.cancel}
            onDelete={deletion.open}
            onPickImage={media.pick}
          />
          {/* Everything under the cover sits on the 24-pt page gutter (#626: the stats and About
              cards ran edge to edge, rows and headers at 16). */}
          <View style={styles.body}>
          <ClubSummary club={club} upcomingCount={detail.data?.upcomingEvents.length ?? 0} pastCount={detail.data?.pastCount ?? 0} />

          {userId && (member || !owner) && (
            <ClubMembershipBar
              club={club}
              owner={owner}
              member={member}
              alertsOn={alertsOn}
              membershipBusy={membership.isPending}
              alertsBusy={alerts.isPending}
              onJoin={join}
              onLeave={leave}
              onToggleAlerts={() => void alerts.mutate(!alertsOn)}
            />
          )}

          {edit.editing ? (
            <>
              <ClubEditForm form={edit.form} errors={edit.errors} saving={edit.saving} userId={userId} nameRef={edit.nameRef} onChange={edit.change} onSave={() => void edit.save()} />
              <ClubStyleEditor club={club} avatarUri={media.avatarUri} saving={style.saving} onSave={(colors, layout) => void style.save(colors, layout)} />
            </>
          ) : (
            <>
              {club.location_name ? <ClubLocationCard club={club} /> : null}
              {club.description ? (
                <View style={[shared.card, { marginBottom: theme.spacing.md, gap: theme.spacing.xs }]}>
                  <Text style={shared.subheading}>About</Text>
                  <Text style={[shared.body, { color: theme.colors.subtext, lineHeight: 22 }]}>{club.description}</Text>
                </View>
              ) : null}
              {member && (
                <ClubUpdates
                  clubId={club.id}
                  posts={posts}
                  likedPostIds={likedPostIds}
                  loading={postsQuery.isLoading}
                  userId={userId}
                  member={member}
                  owner={owner}
                  memberName={memberName}
                  clubName={club.name}
                  onChanged={refetchPosts}
                  createPoll={createPoll}
                  creatingPoll={creatingPoll}
                  useClubPostCard={useClubPostCard}
                  useClubPostComposer={useClubPostComposer}
                />
              )}
            </>
          )}

          <ClubEvents events={detail.data?.upcomingEvents ?? []} />
          <ClubMembersList members={club.club_members} />
          {/* Report club (Dec 5 2026): its picture, colors or name; reports its owner with a copy of them. */}
          {userId && !owner && (
            <Pressable onPress={() => setReportOpen(true)} accessibilityRole="button" testID="club-report" style={styles.report}>
              <Ionicons name="flag-outline" size={16} color={theme.colors.error} />
              <Text style={styles.reportText}>Report club</Text>
            </Pressable>
          )}
          </View>
        </DocScrollView>
      )}

      <ConfirmDialog
        visible={deletion.visible}
        title="Delete club?"
        body={`Delete ${club?.name ?? 'this club'}? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={deletion.deleting}
        onConfirm={() => void deletion.confirm()}
        onCancel={deletion.close}
        testIDPrefix="club-delete-dialog"
      />
      {leaveConfirm.dialog}
      {club && !owner ? (
        <ReportSheet {...reportSending} visible={reportOpen} onDismiss={() => setReportOpen(false)} target={{ id: club.created_by, name: club.name }} kind="club" contextId={club.id} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: theme.spacing.lg },
  report: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, alignSelf: 'center', minHeight: 44, paddingHorizontal: theme.spacing.md, marginTop: theme.spacing.md },
  reportText: { fontSize: theme.font.size.smd, fontWeight: theme.font.weight.semibold, color: theme.colors.error },
})
