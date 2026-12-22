import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import { Text } from '../../../components/ui/Text'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { theme } from '../../../constants'
import { PODIUM_LABELS, publicViewCopy, TOURNAMENT_OFFLINE_COPY, TOURNAMENT_TABS } from '../../../constants/tournamentCopy'
import type { TournamentTabName } from '../../../types'
import { useSession } from '../../../contexts/session'
import { useRequireSignIn } from '../../../hooks/useRequireSignIn'
import { useHideBlocked } from '../../../hooks/useHideBlocked'
import { notifyInfo } from '../../../utils/notify'
import { useNeedsConnection } from '../../../hooks/useNeedsConnection'
import { searchProfiles } from '../../../hooks/tournament/api'
import { useTournamentActions } from '../../../hooks/tournament/useTournamentActions'
import { useTournamentData } from '../../../hooks/tournament/useTournamentData'
import { RefreshControl } from '../../../components/RefreshControl'
import { generateSchedule, nextStageStart, scheduleBracket } from '../../../lib/tournamentSchedule'
import { generateBracket } from '../../../lib/tournamentBracket'
import { avoidPoolRematches, computeStandings, DEFAULT_TIEBREAKERS, seedsFromPools } from '../../../lib/tournamentStandings'
import { poolTables as buildPoolTables, myTournamentResult, podiumsByDivision, podiumWithTeam, resultWrites, tournamentPodium } from '../../../lib/tournamentResults'
import { profileDisplayName } from '../../../utils'
import { routes } from '../../../utils/routes'
import { ConfirmDialog, EmptyState, IconButton, ScreenHeader, ScreenState } from '../../../components/ui'
import { ShareLinkButton } from '../../../components/ShareLinkButton'
import { useUrlParam } from '../../../hooks/useUrlParam'
import { VIEW } from '../../../utils/urlViews'
import { DiscussionTab } from '../../../components/tournament/DiscussionTab'
import { MatchResultSheet } from '../../../components/tournament/MatchResultSheet'
import { ResultsTab } from '../../../components/tournament/ResultsTab'
import { SeedSheet } from '../../../components/tournament/SeedSheet'
import { InviteModal } from '../../../components/tournament/InviteModal'
import { PublicViewNote } from '../../../components/tournament/PublicViewNote'
import { OverviewTab } from '../../../components/tournament/OverviewTab'
import { ScheduleTab } from '../../../components/tournament/ScheduleTab'
import type { TeamCardActions } from '../../../types'
import { TeamsTab } from '../../../components/tournament/TeamsTab'
import { TournamentHero } from '../../../components/tournament/TournamentHero'
import {
  AnnouncementSheet, JoinRequestSheet, PickTeamSheet, PrizeSheet, RegisterSheet,
} from '../../../components/tournament/TournamentSheets'
import type { TournamentTeamWithRoster } from '../../../types'
import type { ScheduleConfig, SetScore, TournamentCommentWithAuthor, TournamentConfirm, TournamentMatchRow } from '../../../types'
import { navigateBack } from '../../../lib/backNav'
import { APP_NAME } from '../../../constants/copy'
import { openPage } from '../../../lib/openPage'

// Handed to Events through this screen's chunk (hooks/offline/keepForOffline says why).
export { keepMyTournaments } from '../../../hooks/tournament/offline/keepMyTournaments'

const EMPTY_COMMENTS: TournamentCommentWithAuthor[] = []

type MovingPlayer = { userId: string; fromTeamId: string; playerName: string }

export default function TournamentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { userId } = useSession()
  const requireSignIn = useRequireSignIn()

  // The tab is in the URL (`?tab=schedule`) so a shared link opens it.
  const [tabIndex, setTabIndex] = useUrlParam('tab', VIEW.tournament.tab)
  const activeTab: TournamentTabName = TOURNAMENT_TABS[tabIndex] ?? 'Overview'
  const setActiveTab = (tab: TournamentTabName) => setTabIndex(Math.max(0, TOURNAMENT_TABS.indexOf(tab)))
  // Matches and pools are only needed once the Schedule or Results tab has been opened.
  const wantsMatches = activeTab === 'Schedule' || activeTab === 'Results'
  const [scheduleOpened, setScheduleOpened] = useState(false)
  useEffect(() => { if (wantsMatches) setScheduleOpened(true) }, [wantsMatches])

  const {
    core, teams: teamsQ, comments: commentsQ, mine, matches: matchesQ, pools: poolsQ, divisions: divisionRows, mentionableUsers,
    loadEarlierComments, loadingEarlierComments, publicView, readAt, savedAnnouncements,
  } = useTournamentData(
    id, userId, { loadMatches: scheduleOpened || wantsMatches },
  )
  const actions = useTournamentActions(id, userId)
  // No signal (#556): the viewer's own tournaments open from the device's copy, to read only; any other says it isn't saved.
  const offline = useNeedsConnection()
  const savedAt = offline && Number.isFinite(readAt) && readAt > 0 ? readAt : null
  const notSaved = offline && !core.data

  // Pull-to-refresh on every tab: one parallel round (disabled queries are no-ops).
  const [refreshing, setRefreshing] = useState(false)
  const refreshAll = useCallback(async () => {
    setRefreshing(true)
    try {
      await Promise.all([core, teamsQ, commentsQ, mine, matchesQ, poolsQ].map(q => q.refetch({ force: true })))
    } finally {
      setRefreshing(false)
    }
  }, [core, teamsQ, commentsQ, mine, matchesQ, poolsQ])
  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={() => { void refreshAll() }} tintColor={theme.colors.primary} />

  // ── UI state ───────────────────────────────────────────────────────────────
  const [showRegister, setShowRegister] = useState(false)
  const [showInvite, setShowInvite] = useState(false)
  const [invitingId, setInvitingId] = useState<string | null>(null)
  const [acceptingInviteId, setAcceptingInviteId] = useState<string | null>(null)
  const [requestingTeam, setRequestingTeam] = useState<TournamentTeamWithRoster | null>(null)
  const [assigningFreeAgent, setAssigningFreeAgent] = useState<TournamentTeamWithRoster | null>(null)
  const [movingPlayer, setMovingPlayer] = useState<MovingPlayer | null>(null)
  const [showPrize, setShowPrize] = useState(false)
  const [showAnnouncement, setShowAnnouncement] = useState(false)
  const [confirm, setConfirm] = useState<TournamentConfirm | null>(null)
  const [scheduleConfig, setScheduleConfig] = useState<ScheduleConfig | null>(null)
  const [resultMatch, setResultMatch] = useState<TournamentMatchRow | null>(null)
  const [showSeeds, setShowSeeds] = useState(false)

  // ── Derived ────────────────────────────────────────────────────────────────
  const hideBlocked = useHideBlocked()
  const tournament = core.data?.tournament ?? null
  const rules = core.data?.rules ?? null
  const prizes = core.data?.prizes ?? []
  const teams = teamsQ.data ?? []
  const commentRows = commentsQ.data?.rows ?? savedAnnouncements ?? undefined
  const comments = useMemo(() => hideBlocked(commentRows ?? EMPTY_COMMENTS, c => c.user_id), [commentRows, hideBlocked])
  const myTeam = mine.data?.team ?? null
  const isCreator = !!(userId && tournament?.created_by === userId)
  const registrationOpen = !!tournament
    && tournament.status === 'published'
    && (!tournament.registration_deadline || new Date(tournament.registration_deadline) > new Date())
  const announcements = comments.filter(c => c.is_announcement && !c.deleted_at)
  const registeredTeams = teams.filter(t => t.status === 'registered')

  const config: ScheduleConfig = scheduleConfig ?? {
    numCourts: tournament?.num_courts ?? 1,
    matchDuration: tournament?.match_duration_minutes ?? 45,
    breakDuration: tournament?.break_duration_minutes ?? 10,
    gamesPerTeam: null,
    teamsPerPool: null,
    restBetweenMatches: true,
  }

  // ── Results (pure, from the cached rows) ───────────────────────────────────
  const matches = useMemo(() => matchesQ.data ?? [], [matchesQ.data])
  const pools = useMemo(() => poolsQ.data ?? [], [poolsQ.data])
  const divisions = useMemo(() => divisionRows ?? [], [divisionRows])
  const teamName = useCallback((tid: string | null) => teams.find(t => t.id === tid)?.name ?? 'TBD', [teams])
  const tiebreakers = rules?.tiebreakers ?? DEFAULT_TIEBREAKERS
  const results = useMemo(() => {
    if (!tournament) return null
    const registeredIds = teams.filter(t => t.status === 'registered').map(t => t.id)
    const poolStage = matches.filter(m => m.stage === 'pool_play')
    const tables = tournament.format === 'pool_play' || tournament.format === 'pool_bracket' ? buildPoolTables(pools, poolStage, tiebreakers) : []
    const overall = tournament.format === 'round_robin' ? computeStandings(registeredIds, matches, tiebreakers) : null
    const bracketRows = matches.filter(m => m.stage === 'bracket')
    const bracketPlayed = bracketRows.some(m => !!m.winner_id)

    let seedPreview: { teamId: string; label: string }[] | null = null
    if (isCreator && !offline && tournament.format === 'pool_bracket' && tables.length > 0 && !bracketPlayed && tournament.status !== 'completed') {
      const poolOf = new Map<string, string>()
      const tierOf = new Map<string, number>()
      const label = new Map<string, string>()
      for (const t of tables) t.rows.forEach((r, i) => { poolOf.set(r.teamId, t.poolKey); tierOf.set(r.teamId, i); label.set(r.teamId, `${t.name} #${i + 1}`) })
      const seeds = avoidPoolRematches(seedsFromPools(tables, tournament.teams_advance_per_pool), poolOf, tierOf)
      seedPreview = seeds.map(teamId => ({ teamId, label: label.get(teamId) ?? '' }))
    }
    return {
      tables,
      overall,
      // With divisions (#623) there is a podium per division instead of one for the tournament.
      podium: divisions.length > 0 ? null : tournamentPodium(matches, tournament, registeredIds, tiebreakers),
      divisionPodiums: divisions.length > 0 ? podiumsByDivision(matches, divisions, tournament) : [],
      seedPreview,
      poolMatchesLeft: poolStage.filter(m => !m.winner_id).length,
      bracketExists: bracketRows.length > 0,
    }
  }, [tournament, teams, matches, pools, divisions, isCreator, offline, tiebreakers])

  const myResult = useMemo(
    () => (myTeam && myTeam.status === 'registered' && results
      ? myTournamentResult(myTeam.id, matches, results.podium ?? podiumWithTeam(results.divisionPodiums, myTeam.id), results.tables, PODIUM_LABELS)
      : null),
    [myTeam, matches, results],
  )

  // The public copy is read-only: registering needs an account in the club.
  const clubName = publicView?.club?.name ?? null
  const publicAction = () => {
    if (!requireSignIn()) return
    if (publicView?.club) openPage(router, routes.club(publicView.club.id))
  }
  const canAct = () => {
    if (!publicView) return requireSignIn()
    publicAction()
    return false
  }

  const goBack = () => (navigateBack(router, routes.app()))

  // ── Handlers ───────────────────────────────────────────────────────────────

  async function submitRegister(v: { name: string; freeAgent: boolean }): Promise<boolean> {
    if (!userId) return false
    const name = v.freeAgent ? (tournament?.team_mode === 'solo' ? 'Solo sign-up' : `Free Agent - ${userId.slice(0, 6)}`) : v.name
    const done = await actions.register.mutate({ name, freeAgent: v.freeAgent })
    if (done) setShowRegister(false)
    return !!done
  }

  async function acceptInvite(inviteId: string) {
    setAcceptingInviteId(inviteId)
    await actions.acceptInvite.mutate(inviteId)
    setAcceptingInviteId(null)
  }

  async function sendInvite(inviteeId: string) {
    if (!myTeam) return
    setInvitingId(inviteeId)
    await actions.sendInvite.mutate({ teamId: myTeam.id, inviteeId })
    setInvitingId(null)
  }

  async function sendJoinRequest(team: TournamentTeamWithRoster) {
    const done = await actions.sendJoinRequest.mutate(team.id)
    if (done) setRequestingTeam(null)
  }

  async function runConfirmed() {
    const c = confirm
    if (!c) return
    if (c.kind === 'withdraw' && myTeam) await actions.withdraw.mutate(myTeam.id)
    else if (c.kind === 'removeTeam') await actions.removeTeam.mutate(c.teamId)
    else if (c.kind === 'deleteComment') await actions.deleteComment.mutate(c.commentId)
    else if (c.kind === 'deletePrize') await actions.deletePrize.mutate(c.prizeId)
    else if (c.kind === 'seedBracket') await seedBracket()
    setConfirm(null)
  }

  async function generate(): Promise<boolean> {
    if (!tournament) return false
    if (registeredTeams.length < 2) {
      notifyInfo('Not enough teams', 'Need at least 2 registered teams to generate a schedule.')
      return false
    }
    const schedule = generateSchedule({
      format: tournament.format,
      startDate: new Date(tournament.start_date),
      teamIds: registeredTeams.map(t => t.id),
      seeds: Object.fromEntries(registeredTeams.map(t => [t.id, t.seed])),
      refs: tournament.has_refs,
      bracketType: tournament.bracket_type ?? 'single',
      thirdPlace: !!rules?.third_place_match,
      config,
    })
    return !!(await actions.replaceSchedule.mutate(schedule))
  }

  async function seedBracket() {
    if (!tournament || !results?.seedPreview) return
    const rows = generateBracket(results.seedPreview.map(s => s.teamId), tournament.bracket_type ?? 'single', !!rules?.third_place_match)
    const start = nextStageStart(matches.filter(m => m.stage === 'pool_play').map(m => m.scheduled_at), config, new Date(tournament.start_date))
    await actions.seedBracket.mutate(scheduleBracket(rows, start, config))
  }

  async function submitResult(v: { winnerId: string; sets: SetScore[]; forfeit: boolean }): Promise<boolean> {
    if (!tournament || !resultMatch) return false
    const writes = resultWrites({ match: resultMatch, winnerId: v.winnerId, matches, tournament, teamIds: registeredTeams.map(t => t.id), tiebreakers, divisions })
    if (writes.blocked) {
      notifyInfo('Result not saved', writes.blocked)
      return false
    }
    const done = await actions.recordResult.mutate({ matchId: resultMatch.id, ...v, writes })
    if (done) {
      setResultMatch(null)
      if (writes.nextStatus === 'completed') notifyInfo('Tournament complete', 'Final results are in. Trophies are on the winners\' profiles and the podium is on the Results tab.')
    }
    return !!done
  }

  async function pickForFreeAgent(target: TournamentTeamWithRoster) {
    const fa = assigningFreeAgent
    const memberId = fa?.members[0]?.user_id
    if (!fa || !memberId) return
    const done = await actions.assignFreeAgent.mutate({ freeAgentTeamId: fa.id, userId: memberId, targetTeamId: target.id })
    if (done) setAssigningFreeAgent(null)
  }

  async function pickForMovingPlayer(target: TournamentTeamWithRoster) {
    if (!movingPlayer) return
    const done = await actions.movePlayer.mutate({ fromTeamId: movingPlayer.fromTeamId, userId: movingPlayer.userId, toTeamId: target.id })
    if (done) setMovingPlayer(null)
  }

  const teamActions: TeamCardActions = {
    onInvite: () => setShowInvite(true),
    onMovePlayer: setMovingPlayer,
    onApprove: teamId => { void actions.approveTeam.mutate(teamId) },
    onMarkPaid: teamId => { void actions.markPaid.mutate(teamId) },
    onRemove: (teamId, teamName) => setConfirm({ kind: 'removeTeam', teamId, teamName }),
    onAssign: setAssigningFreeAgent,
    onRequestJoin: team => { if (canAct()) setRequestingTeam(team) },
    onApproveRequest: req => {
      void actions.approveJoinRequest.mutate({ requestId: req.id, requesterId: req.requester_id, teamId: req.team_id })
    },
    onDeclineRequest: requestId => { void actions.declineJoinRequest.mutate(requestId) },
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  const confirmCopy = (() => {
    if (!confirm) return { title: '', body: '', label: '' }
    if (confirm.kind === 'withdraw' && myTeam?.status === 'free_agent' && tournament?.team_mode === 'solo') return { title: 'Leave?', body: 'Take your name off the sign-up list?', label: 'Leave' }
    if (confirm.kind === 'withdraw') return { title: 'Withdraw?', body: `Remove "${myTeam?.name ?? 'your team'}" from the tournament?`, label: 'Withdraw' }
    if (confirm.kind === 'removeTeam') return { title: 'Remove team?', body: `Remove "${confirm.teamName}" from the tournament?`, label: 'Remove' }
    if (confirm.kind === 'seedBracket') {
      return {
        title: results?.bracketExists ? 'Reseed the bracket?' : 'Create the bracket?',
        body: `${results?.seedPreview?.length ?? 0} teams go into the bracket in the order shown.${results?.poolMatchesLeft ? ' Some pool matches have no result yet.' : ''}`,
        label: results?.bracketExists ? 'Reseed' : 'Create',
      }
    }
    if (confirm.kind === 'deletePrize') return { title: 'Delete prize?', body: `Take "${confirm.label}" off the prize list?`, label: 'Delete' }
    return { title: 'Delete comment?', body: "This can't be undone.", label: 'Delete' }
  })()
  const confirmBusy = actions.withdraw.isPending || actions.removeTeam.isPending || actions.deleteComment.isPending || actions.deletePrize.isPending || actions.seedBracket.isPending

  const notFound = !!core.data && !core.data.tournament
  const showBackHeader = notFound || notSaved || (!!core.error && !core.data)

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      {showBackHeader && <ScreenHeader title="Tournament" safeTop onBack={goBack} />}

      {notSaved ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState
            testID="tournament-not-saved"
            icon="cloud-offline-outline"
            title={TOURNAMENT_OFFLINE_COPY.notSavedTitle}
            body={TOURNAMENT_OFFLINE_COPY.notSavedBody}
            actionLabel={TOURNAMENT_OFFLINE_COPY.seeSaved}
            onAction={() => router.replace(routes.tournaments())}
          />
        </View>
      ) : (
      <ScreenState
        loading={core.isLoading}
        ready={!!core.data}
        error={!!core.error}
        onRetry={() => { void core.refetch({ force: true }) }}
        empty={notFound}
        emptyIcon="trophy-outline"
        emptyTitle="Tournament not found"
        emptyBody="It may have been removed, or it isn't visible to you."
      >
        {tournament && (
          <>
            <TournamentHero
              tournament={tournament}
              onBack={goBack}
              savedAt={savedAt}
              actions={(
                <>
                  {isCreator && !offline && (
                    <IconButton
                      icon="create-outline"
                      label="Edit tournament"
                      onPress={() => router.push(routes.tournamentEdit(tournament.id))}
                      testID="tournament-edit-button"
                    />
                  )}
                  <ShareLinkButton
                    path={routes.tournament(tournament.id, { tab: tabIndex })}
                    title={`${tournament.title} on ${APP_NAME}`}
                    screen="tournament"
                    filtered={tabIndex > 0}
                    testID="tournament-share-button"
                  />
                </>
              )}
            />

            {/* Tab bar: scrolls sideways when five labels don't fit (narrow phones), spreads out otherwise. */}
            <View style={{ borderBottomWidth: 1, borderBottomColor: theme.colors.border, backgroundColor: theme.colors.background }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                accessibilityRole="tablist"
                // The first label lines up with the page's 24 pt gutter (each tab pads 12 itself).
                contentContainerStyle={{ flexGrow: 1, paddingHorizontal: theme.spacing.lg - 12 }}
              >
                {TOURNAMENT_TABS.map(tab => (
                  <TouchableOpacity
                    key={tab}
                    onPress={() => setActiveTab(tab)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: activeTab === tab }}
                    testID={`tournament-tab-${tab.toLowerCase()}`}
                    style={{
                      flexGrow: 1, paddingVertical: 13, paddingHorizontal: 12, alignItems: 'center',
                      borderBottomWidth: 2.5,
                      borderBottomColor: activeTab === tab ? theme.colors.primary : 'transparent',
                    }}
                  >
                    <Text style={{
                      fontFamily: activeTab === tab ? theme.fonts.bodySemiBold : theme.fonts.body,
                      fontSize: theme.font.size.smd,
                      color: activeTab === tab ? theme.colors.text : theme.colors.subtext,
                    }}>{tab}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {publicView && <PublicViewNote clubName={clubName} isGuest={!userId} onAction={publicAction} />}

            {activeTab === 'Overview' && (
              <OverviewTab
                refreshControl={refreshControl}
                tournament={tournament}
                rules={rules}
                prizes={prizes}
                teams={teams}
                myTeam={myTeam}
                invites={mine.data?.invites ?? []}
                announcements={announcements}
                isCreator={isCreator}
                registrationOpen={registrationOpen}
                withdrawing={actions.withdraw.isPending}
                publishing={actions.publishTournament.isPending}
                acceptingInviteId={acceptingInviteId}
                onGoToTeams={() => setActiveTab('Teams')}
                onWithdraw={() => setConfirm({ kind: 'withdraw' })}
                onRegister={() => { if (canAct()) setShowRegister(true) }}
                onSignUpSolo={() => { if (canAct()) void submitRegister({ name: 'Solo sign-up', freeAgent: true }) }}
                signingUp={actions.register.isPending}
                onMakeTeams={() => router.push(routes.tournamentMakeTeams(id))}
                onAcceptInvite={inviteId => { void acceptInvite(inviteId) }}
                onDeclineInvite={inviteId => { void actions.declineInvite.mutate(inviteId) }}
                onAddAnnouncement={() => setShowAnnouncement(true)}
                onAddPrize={() => setShowPrize(true)}
                onDeletePrize={(prizeId, label) => setConfirm({ kind: 'deletePrize', prizeId, label })}
                onPublish={() => { void actions.publishTournament.mutate() }}
                registeredTeams={registeredTeams.length}
                podium={results?.podium ?? null}
                divisionPodiums={results?.divisionPodiums ?? []}
                myTeamId={myTeam?.id ?? null}
                teamName={teamName}
                myResult={myResult}
              />
            )}

            {activeTab === 'Teams' && (
              <TeamsTab
                refreshControl={refreshControl}
                teams={teams}
                myTeam={myTeam}
                viewerId={userId}
                isCreator={isCreator}
                registrationOpen={registrationOpen}
                joinRequests={mine.data?.joinRequests ?? []}
                actions={teamActions}
                onSetSeeds={() => setShowSeeds(true)}
                soloMode={tournament.team_mode === 'solo'}
                onMakeTeams={() => router.push(routes.tournamentMakeTeams(id))}
              />
            )}

            {activeTab === 'Schedule' && (
              <ScheduleTab
                refreshControl={refreshControl}
                tournament={tournament}
                teams={teams}
                matches={matchesQ.data ?? []}
                matchesLoading={matchesQ.isLoading}
                matchesError={!!matchesQ.error}
                onRetryMatches={() => { void matchesQ.refetch({ force: true }) }}
                myTeam={myTeam}
                isCreator={isCreator}
                config={config}
                onConfigChange={setScheduleConfig}
                generating={actions.replaceSchedule.isPending}
                onGenerate={generate}
                publishing={actions.publishSchedule.isPending}
                onPublishSchedule={() => { void actions.publishSchedule.mutate() }}
                savingMatch={actions.saveMatch.isPending}
                onSaveMatch={async (matchId, scheduledAt, court, teamAId, teamBId) =>
                  !!(await actions.saveMatch.mutate({ matchId, scheduledAt, court, teamAId, teamBId }))}
                poolName={pid => pools.find(pl => pl.id === pid)?.name ?? null}
                onRecordResult={setResultMatch}
                savedAt={savedAt}
              />
            )}

            {activeTab === 'Results' && results && (
              <ResultsTab
                refreshControl={refreshControl}
                tournament={tournament}
                matches={matches}
                loading={matchesQ.isLoading || poolsQ.isLoading}
                error={!!matchesQ.error || !!poolsQ.error}
                onRetry={() => { void matchesQ.refetch({ force: true }); void poolsQ.refetch({ force: true }) }}
                teamName={teamName}
                myTeam={myTeam}
                isCreator={isCreator}
                poolTables={results.tables}
                overall={results.overall}
                podium={results.podium}
                divisionPodiums={results.divisionPodiums}
                myTeamId={myTeam?.id ?? null}
                seedPreview={results.seedPreview}
                poolMatchesLeft={results.poolMatchesLeft}
                bracketExists={results.bracketExists}
                seeding={actions.seedBracket.isPending}
                onSeedBracket={() => setConfirm({ kind: 'seedBracket' })}
                onPressMatch={isCreator && !offline ? setResultMatch : undefined}
                savedAt={savedAt}
              />
            )}

            {activeTab === 'Discussion' && publicView && (
              <EmptyState icon="chatbubbles-outline" title="Members only" body={publicViewCopy(clubName, !userId).discussion} />
            )}

            {activeTab === 'Discussion' && !publicView && (
              <DiscussionTab
                refreshControl={refreshControl}
                comments={commentsQ.data ? comments : EMPTY_COMMENTS}
                hasEarlier={commentsQ.data?.hasEarlier ?? false}
                loadingEarlier={loadingEarlierComments}
                onLoadEarlier={() => { void loadEarlierComments() }}
                loading={commentsQ.isLoading}
                error={!!commentsQ.error}
                onRetry={() => { void commentsQ.refetch({ force: true }) }}
                viewerId={userId}
                isCreator={isCreator}
                mentionableUsers={mentionableUsers}
                onPost={actions.postComment}
                onRequestDelete={commentId => setConfirm({ kind: 'deleteComment', commentId })}
              />
            )}

            {/* ── Sheets and dialogs ──────────────────────────────────────────── */}
            <RegisterSheet
              visible={showRegister}
              onDismiss={() => setShowRegister(false)}
              tournament={tournament}
              full={tournament.max_teams !== null && registeredTeams.length >= tournament.max_teams}
              busy={actions.register.isPending}
              onSubmit={submitRegister}
            />

            <InviteModal
              visible={showInvite}
              onClose={() => setShowInvite(false)}
              viewerId={userId}
              teams={teams}
              invitingId={invitingId}
              onInvite={inviteeId => { void sendInvite(inviteeId) }}
              onSearch={searchProfiles}
            />

            <JoinRequestSheet
              team={requestingTeam}
              onDismiss={() => setRequestingTeam(null)}
              busy={actions.sendJoinRequest.isPending}
              onSend={team => { void sendJoinRequest(team) }}
            />

            <PickTeamSheet
              visible={!!assigningFreeAgent}
              title="Assign to Team"
              subtitle={`Move ${assigningFreeAgent?.members[0]?.profiles ? profileDisplayName(assigningFreeAgent.members[0].profiles) : 'free agent'} to:`}
              teams={registeredTeams}
              onPick={team => { void pickForFreeAgent(team) }}
              onDismiss={() => setAssigningFreeAgent(null)}
            />

            <PickTeamSheet
              visible={!!movingPlayer}
              title="Move Player"
              subtitle={`Move ${movingPlayer?.playerName ?? 'player'} to:`}
              teams={registeredTeams.filter(t => t.id !== movingPlayer?.fromTeamId)}
              onPick={team => { void pickForMovingPlayer(team) }}
              onDismiss={() => setMovingPlayer(null)}
            />

            <PrizeSheet
              visible={showPrize}
              onDismiss={() => setShowPrize(false)}
              busy={actions.addPrize.isPending}
              onSubmit={async v => {
                const done = await actions.addPrize.mutate({ ...v, displayOrder: prizes.length })
                if (done) setShowPrize(false)
                return !!done
              }}
            />

            <AnnouncementSheet
              visible={showAnnouncement}
              onDismiss={() => setShowAnnouncement(false)}
              busy={actions.postAnnouncement.isPending}
              onSubmit={async body => {
                const done = await actions.postAnnouncement.mutate(body)
                if (done) setShowAnnouncement(false)
                return !!done
              }}
            />

            <MatchResultSheet
              match={resultMatch}
              teamName={teamName}
              setsToWin={rules?.sets_to_win ?? 2}
              busy={actions.recordResult.isPending}
              onDismiss={() => setResultMatch(null)}
              onSubmit={submitResult}
            />

            <SeedSheet
              visible={showSeeds}
              teams={registeredTeams}
              busy={actions.saveSeeds.isPending}
              onDismiss={() => setShowSeeds(false)}
              onSave={async seeds => !!(await actions.saveSeeds.mutate(seeds))}
            />

            <ConfirmDialog
              visible={!!confirm}
              title={confirmCopy.title}
              body={confirmCopy.body}
              confirmLabel={confirmCopy.label}
              destructive={confirm?.kind !== 'seedBracket'}
              loading={confirmBusy}
              onConfirm={() => { void runConfirmed() }}
              onCancel={() => setConfirm(null)}
            />
          </>
        )}
      </ScreenState>
      )}
    </View>
  )
}
