import React, { useState } from 'react'
import { Platform, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useIsNarrowWeb } from '../../hooks/useIsNarrowWeb'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { useOpenDm } from '../../hooks/useOpenDm'
import { useSilencedUserIds } from '../../hooks/useSilencedUsers'
import {
  attendeeRemoveTarget, eventCardSeed, eventDateMs, guestRemoveTarget, isEventOver, isViewerNoShow,
  useCohosts, useDeleteEvent, useEventAttendance, useEventData,
  useEventDiscussion, useEventRecap, useEventTabs, useEventTeams, useEventViewerStatus, useJoinIntent,
  useLeaveFlow, useRemoveDialog, useTeamDrag,
} from '../../hooks/event'
import { gameRemoval } from '../../hooks/event/rules'
import { useEventBack } from '../../hooks/event/useEventBack'
import { useEventFirstPaint } from '../../hooks/event/useEventFirstPaint'
import { useCourtQueue } from '../../hooks/event/useCourtQueue'
import { useRunningLate } from '../../hooks/event/useRunningLate'
import { usePlayedWith } from '../../hooks/usePlayedWith'
import { useFriendButton } from '../../hooks/useFriendButton'
import { usePlayerPicker } from '../../hooks/usePlayerPicker'
import { showPlayedWith } from '../../utils/playedWith'
import { Pager } from '../../components/Pager'
import { EmptyState, ScreenState } from '../../components/ui'
import { CheersTab } from '../../components/event/CheersTab'
import { DetailsTab } from '../../components/event/DetailsTab'
import { DiscussionTab } from '../../components/event/DiscussionTab'
import { PeopleTab } from '../../components/event/PeopleTab'
import { EventHeaderActions } from '../../components/event/EventHeaderActions'
import { EventHero } from '../../components/event/EventHero'
import { EventDetailSkeleton } from '../../components/event/EventDetailSkeleton'
import { EventTabBar } from '../../components/event/EventTabBar'
import { EventFooter } from '../../components/event/EventFooter'
import { EventRecapCards } from '../../components/event/EventRecapCards'
import { EventDialogs } from '../../components/event/EventDialogs'
import { DragGhost } from '../../components/event/DragGhost'
import { PayToJoinSheet } from '../../components/event/PayToJoinSheet'
import { PassPickerSheet } from '../../components/event/PassPickerSheet'
import { useMyTeamSpot } from '../../hooks/event/useMyTeamSpot'
import { usePaymentLinked, usePayToJoin } from '../../hooks/event/usePayToJoin'
import { canJoinWithCredit } from '../../utils/payRefund'
import { heldFooter, showsJoinAtOnce } from '../../utils/payToJoin'
import { PAY_COPY, REFUND_COPY, TEAM_COPY } from '../../constants/payCopy'
import { formatCents } from '../../utils/price'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { theme, SWIPE_NAVIGATION } from '../../constants'
import { EVENT_LOAD_ERROR, SERVER_DOWN_COPY } from '../../constants/copy'
import { openTab } from '../../lib/openTab'
import { EVENT_TAB } from '../../utils/eventDetail'
import { profileDisplayName } from '../../utils'
import { routes } from '../../utils/routes'
import { useUrlParam } from '../../hooks/useUrlParam'
import { VIEW } from '../../utils/urlViews'
import type { EventDialog } from '../../types'
import { openPage } from '../../lib/openPage'

// Handed to Events through this screen's chunk (hooks/useKeepMyGames says why).
export { keepForOffline } from '../../hooks/offline/keepForOffline'

/**
 * Event detail: banner + Details / People / Discussion / Cheers tabs, the RSVP
 * footer and the host's dialogs. This screen only composes (#354): data and
 * writes live in `hooks/event/*` (tabs, discussion, join intent, leave, recap,
 * delete), the decisions in `utils/eventDetail.ts`, and every sheet and dialog
 * in `EventDialogs`.
 *
 * Web loads this screen in its own chunk (EventDetailRoute.web.tsx), together
 * with Reanimated and Gesture Handler for the team drag (#193); the app root on
 * web has no GestureHandlerRootView, so the screen brings its own.
 */
function withWebGestureRoot(screen: React.ReactElement) {
  return Platform.OS === 'web'
    ? <GestureHandlerRootView style={{ flex: 1 }}>{screen}</GestureHandlerRootView>
    : screen
}

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const isMobileWeb = useIsNarrowWeb()

  // ── Data + writes ──────────────────────────────────────────────────────────
  const data = useEventData(id)
  const { event, userId, cohosts, roster } = data
  const isOwner = !!event && event.created_by === userId
  const isHostOrCohost = isOwner || cohosts.some(c => c.user_id === userId)
  const cancelled = !!event?.cancelled_at
  /** Played to the end: a cancelled game has no recap, cheers or score. */
  const eventOver = isEventOver(event) && !cancelled
  useEventFirstPaint(!!event)

  const payLinked = usePaymentLinked(id)
  const attendance = useEventAttendance(data, { joinAtOnce: showsJoinAtOnce(payLinked, isHostOrCohost) })
  const teams = useEventTeams(data, isHostOrCohost)
  const drag = useTeamDrag(teams.moveToTeam)
  const cohostsApi = useCohosts(data)
  const removeDialog = useRemoveDialog()
  const { openDm, sendDm } = useOpenDm()
  // Only hosts/co-hosts get roster Message actions, so only they need silences.
  // One-directional by RLS: a host can't learn who has silenced *them*.
  const { silencedUserIds } = useSilencedUserIds(isHostOrCohost)
  const [dialog, setDialog] = useState<EventDialog>(null)

  // ── Tabs (URL, mount on first visit, document scroll on mobile web) ───────
  const { activeTab, selectTab, mountedTabs, docScrollActive, cheers } = useEventTabs(data, isMobileWeb)
  const discussion = useEventDiscussion(data, { isHostOrCohost, active: activeTab === EVENT_TAB.discussion })
  // The People tab's Courts card (#333): read, kept live and saved here once the tab is first
  // drawn, as the card did itself before refactor 11/12.
  const courtQueue = useCourtQueue(event?.id, { enabled: !!event && mountedTabs.has(EVENT_TAB.people) })

  const { status: eventStatus, paymentAccess, payments } = useEventViewerStatus(data, isHostOrCohost)
  const [footerHeight, setFooterHeight] = useState(80)
  const runningLate = useRunningLate(data, eventStatus.isAttending)
  const pay = usePayToJoin({ eventId: id, isAttending: eventStatus.isAttending, title: event?.title ?? '' })
  const hostName = event?.profiles ? profileDisplayName(event.profiles) : 'the host'
  // A game with a Team pass (Dec 5 2026): Join opens Individual | Team pass. Not for hosts, nor
  // when an open play credit pays (a credit is one spot), nor on a game that needs approval.
  const offerPasses = !!pay.teamPass && !isHostOrCohost && !canJoinWithCredit(pay.creditSpots) && event?.requires_approval !== true

  const joinIntent = useJoinIntent({ eventId: id, userId, event, loading: data.isLoading, status: eventStatus, over: eventOver, requiresApproval: event?.requires_approval === true, attendance })
  // On someone's Team pass (Dec 5 2026): leaving gives the spot back to that player's team.
  const teamLeadId = useMyTeamSpot(id, userId, eventStatus.isAttending)
  const teamLead = teamLeadId ? roster.rows.find(r => r.user_id === teamLeadId)?.profiles : null
  const teamOf = teamLeadId ? (teamLead ? `${profileDisplayName(teamLead)}'s team` : 'the team that paid for it') : null
  const leave = useLeaveFlow({ event, userId, status: eventStatus, isHostOrCohost, iPaid: payments.iPaid, hostName, attendance, sendDm, openDm, pay, teamOf })
  const recap = useEventRecap({ eventId: id, userId, event, rows: roster.rows, over: eventOver })
  // "You played with" reads while its card can draw: the Details tab, a game the viewer played, a week after it ended.
  const playedWith = usePlayedWith(event?.id, {
    enabled: !!event && eventOver && recap.attended && mountedTabs.has(EVENT_TAB.details)
      && showPlayedWith(eventDateMs(event.event_date) + (event.duration_minutes ?? 120) * 60_000, Date.now()),
  })
  const goBack = useEventBack()
  const deleteEvent = useDeleteEvent(id, userId)
  const removal = event ? gameRemoval({
    cancelled, userId, startsAtMs: eventDateMs(event.event_date), hostId: event.created_by,
    playerIds: roster.rows.map(r => r.user_id), guestAdders: data.allGuests.map(g => g.added_by), cohostIds: cohosts.map(c => c.user_id),
  }) : null

  // No signal (#556): the viewer's own games open from the device's copy; any other says it isn't saved.
  // Edit and Delete go; each button below asks useNeedsConnection itself.
  const offline = useNeedsConnection()
  const [posted, setPosted] = useUrlParam('posted', VIEW.event.posted)
  const headerActions = (
    <EventHeaderActions
      eventId={id}
      tab={activeTab}
      title={event?.title}
      eventDate={event?.event_date}
      canManage={isHostOrCohost && !offline && !cancelled}
      removal={removal}
      deleting={deleteEvent.isPending}
      onBack={goBack}
      onEdit={() => router.push(routes.host({ edit: id }))}
      onDelete={() => setDialog({ kind: 'delete' })}
      onManageCohosts={isOwner ? cohostsApi.open : undefined}
      posted={posted}
      onPostedSeen={() => setPosted(false)}
    />
  )
  const loadError = data.loadError ? EVENT_LOAD_ERROR : data.notFound ? 'Game not found' : null
  const notSaved = offline && !data.notFound && (data.isLoading || !!data.loadError)
  const openProfile = (profileId: string) => openPage(router, routes.profileOf(profileId))
  const placeholder = <View style={{ flex: 1 }} />

  return withWebGestureRoot(
    <View
      ref={drag.containerRef}
      style={[
        { backgroundColor: theme.colors.background },
        // Doc-scroll mode: auto height so content extends the document (body scrolls)
        docScrollActive ? ({ minHeight: '100dvh' } as object) : { flex: 1 },
      ]}
      pointerEvents={removeDialog.target !== null || dialog?.kind === 'deny' ? 'none' : 'auto'}
      onLayout={drag.measureContainerOffset}
    >
      <Stack.Screen options={{ headerShown: false, gestureEnabled: SWIPE_NAVIGATION.back }} />

      {notSaved ? (
        <View style={{ flex: 1, justifyContent: 'center', paddingTop: insets.top }}>
          <EmptyState
            testID="event-not-saved"
            icon="cloud-offline-outline"
            title={SERVER_DOWN_COPY.notSavedTitle}
            body={SERVER_DOWN_COPY.notSavedBody}
            actionLabel={SERVER_DOWN_COPY.seeSaved}
            onAction={() => openTab(router, routes.app(), 'replace')}
          />
        </View>
      ) : data.isLoading && !loadError ? (
        <EventDetailSkeleton seed={event ?? eventCardSeed(id)} topInset={insets.top} />
      ) : (
      <ScreenState loading={data.isLoading} ready={!!event && !data.isLoading && !loadError} error={loadError} onRetry={() => { void data.retry() }}>
        {event && (
          <>
            {/* Fixed header: banner + tabs */}
            <View style={{ backgroundColor: theme.colors.background }}>
              <EventHero event={event} topInset={Platform.OS !== 'web' ? insets.top : 0} savedAt={offline ? data.readAt : null} />
              <EventTabBar activeTab={activeTab} peopleCount={eventStatus.count} onSelect={selectTab} />
            </View>

            <Pager
              page={activeTab}
              onPageChange={selectTab}
              pagerBlockedRef={drag.pagerBlockedRef}
              staticRender={isMobileWeb}
              autoHeight={docScrollActive}
            >
              {mountedTabs.has(EVENT_TAB.details) ? (
                <DetailsTab
                  event={event}
                  data={data}
                  eventStatus={eventStatus}
                  isOwner={isOwner}
                  docScrollActive={docScrollActive}
                  descFooterHeight={footerHeight}
                  bottomInset={insets.bottom}
                  onOpenProfile={openProfile}
                  onMessageHost={hostId => { void openDm(hostId) }}
                  onManageCohosts={cohostsApi.open}
                  onOpenNotificationSettings={() => router.push(routes.settings('notifications'))}
                  payments={paymentAccess.canToggle ? payments : null}
                  noShow={isViewerNoShow(roster.rows, userId)}
                  isHostOrCohost={isHostOrCohost}
                  recap={eventOver ? <EventRecapCards event={event} userId={userId} recap={recap} playedWith={playedWith.rows} onOpenProfile={openProfile} onFriendMessage={playedWith.onFriendMessage} useFriendButton={useFriendButton} /> : null}
                  onOpenPeople={() => selectTab(EVENT_TAB.people)}
                  pay={pay}
                  runningLate={runningLate}
                />
              ) : placeholder}

              {mountedTabs.has(EVENT_TAB.people) ? (
                <PeopleTab
                  event={event}
                  eventStatus={eventStatus}
                  data={data}
                  teams={teams}
                  drag={drag}
                  attendance={attendance}
                  isHostOrCohost={isHostOrCohost}
                  isMobileWeb={isMobileWeb}
                  docScrollActive={docScrollActive}
                  onOpenProfile={openProfile}
                  onRemoveAttendee={p => removeDialog.open(attendeeRemoveTarget(p))}
                  onRemoveGuest={g => removeDialog.open(guestRemoveTarget(g))}
                  onDeny={(uid, displayName) => setDialog({ kind: 'deny', target: { userId: uid, displayName } })}
                  onMessage={uid => { void openDm(uid) }}
                  silencedUserIds={silencedUserIds}
                  payments={paymentAccess.canSeeAll ? payments : null}
                  courtQueue={courtQueue}
                />
              ) : placeholder}

              {mountedTabs.has(EVENT_TAB.discussion) ? (
                <DiscussionTab {...discussion} data={data} isHostOrCohost={isHostOrCohost} isActive={activeTab === EVENT_TAB.discussion} bottomInset={insets.bottom} />
              ) : placeholder}

              {mountedTabs.has(EVENT_TAB.cheers) ? (
                <CheersTab
                  cheers={cheers}
                  isEventOver={eventOver}
                  isAttending={eventStatus.isAttending}
                  isOwner={eventStatus.isOwner}
                  data={data}
                  teams={teams}
                  isMobileWeb={isMobileWeb}
                  bottomInset={insets.bottom}
                />
              ) : placeholder}
            </Pager>

            {/* Offline the footer says "Needs a connection", so an old copy can't be joined or left either. */}
            {activeTab === EVENT_TAB.details && (!data.seedOnly || offline) && (
              <EventFooter
                event={event}
                over={eventOver}
                status={eventStatus}
                attendance={attendance}
                recap={recap}
                onLeave={leave.open}
                onAddGuest={() => setDialog({ kind: 'guest' })}
                onGiveCheers={() => selectTab(EVENT_TAB.cheers)}
                docScrollActive={docScrollActive}
                bottomInset={insets.bottom}
                onHeightChange={setFooterHeight}
                payPriceCents={pay.link && !isHostOrCohost ? pay.link.price_cents : null}
                creditJoinLabel={!isHostOrCohost && canJoinWithCredit(pay.creditSpots) ? REFUND_COPY.joinWithCredit : null}
                onJoinWithCredit={() => { void pay.joinWithCredit() }}
                payHeld={!isHostOrCohost && eventStatus.isAttending && heldFooter(pay.phase, pay.priceCents, 0)
                  ? { phase: pay.phase, priceCents: pay.priceCents, msLeft: pay.msLeft, onPress: pay.openSheet, giveUpLabel: pay.isTeam ? PAY_COPY.giveUpTeam : undefined }
                  : null}
                onJoinPick={offerPasses ? () => { track(ANALYTICS_EVENTS.payPassPickerShown, {}); pay.openPassSheet() } : undefined}
                joinPickLabel={offerPasses && pay.link ? TEAM_COPY.joinFrom(formatCents(Math.min(pay.link.price_cents, pay.teamPass?.price_cents ?? Infinity))) : null}
                hideAddGuest={!!pay.teamPass && !isHostOrCohost}
              />
            )}
          </>
        )}
      </ScreenState>
      )}

      <EventDialogs
        event={event}
        status={eventStatus}
        hostName={hostName}
        viewerFirstName={data.viewerProfile?.first_name ?? null}
        isMobileWeb={isMobileWeb}
        dialog={dialog}
        onCloseDialog={() => setDialog(null)}
        attendance={attendance}
        cohosts={cohostsApi}
        removeDialog={removeDialog}
        joinIntent={joinIntent}
        leave={leave}
        onPlayerSetup={() => router.push(routes.welcome(routes.event(id)))}
        onConfirmDelete={() => { void deleteEvent.mutate(undefined) }}
        removal={removal}
        paidOnline={payLinked}
        inGame={[...(userId ? [userId] : []), ...roster.attendingRows.map(r => r.user_id)]}
        usePlayerPicker={usePlayerPicker}
      />

      {/* Back / Share / Edit float over the cover (rendered last so they sit on top) */}
      {headerActions}

      <PayToJoinSheet pay={pay} isAttending={eventStatus.isAttending} />
      <PassPickerSheet pay={pay} spotsLeft={eventStatus.spotsLeft} onJoinIndividual={() => { void attendance.join() }} joining={attendance.joining} />

      <DragGhost drag={drag} attendees={roster.attendees} assignments={teams.assignments} />
    </View>
  )
}
