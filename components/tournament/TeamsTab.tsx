import React from 'react'
import { ScrollView, View } from 'react-native'
import { Text } from '../ui/Text'
import type { RefreshControlProps } from 'react-native'
import { theme } from '../../constants'
import { SKILL_LEVEL_LABELS } from '../../constants/copy'
import { profileDisplayName } from '../../utils'
import { Button } from '../Button'
import type { TournamentTeam, TournamentTeamWithRoster } from '../../types'
import type { TournamentJoinRequestWithRequester } from '../../types'
import { TeamCard } from './TeamCard'
import type { TeamCardActions } from '../../types'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { MiniButton, TeamSectionLabel } from './TournamentBits'
import { ts } from './tournamentStyles'
import { canMakeTeams, freeAgentTeams } from '../../hooks/tournament/rules'

type Props = {
  /** Pull-to-refresh for the whole tournament page. */
  refreshControl?: React.ReactElement<RefreshControlProps>
  teams: TournamentTeamWithRoster[]
  myTeam: TournamentTeam | null
  viewerId: string | null
  isCreator: boolean
  registrationOpen: boolean
  joinRequests: TournamentJoinRequestWithRequester[]
  actions: TeamCardActions
  /** Organizer: open the seeding sheet. */
  onSetSeeds: () => void
  /** Players sign up solo and the organizer makes teams (#282). */
  soloMode: boolean
  onMakeTeams: () => void
}

export function TeamsTab({ teams, myTeam, viewerId, isCreator: isHost, registrationOpen, joinRequests: requests, actions, refreshControl, onSetSeeds, soloMode, onMakeTeams }: Props) {
  // No signal (#556): rosters to read, nothing to change.
  const offline = useNeedsConnection()
  const isCreator = isHost && !offline
  const joinRequests = offline ? [] : requests
  const approved = teams.filter(t => t.status === 'registered' && t.is_approved)
  const pending = teams.filter(t => t.status === 'registered' && !t.is_approved)
  const freeAgents = freeAgentTeams(teams)
  const waitlisted = teams.filter(t => t.status === 'waitlisted')

  const card = (t: TournamentTeamWithRoster) => (
    <TeamCard
      key={t.id}
      team={t}
      isOrganizer={isCreator}
      viewerId={viewerId}
      myTeam={myTeam}
      registrationOpen={registrationOpen && !offline}
      canInvite={!offline}
      joinRequests={joinRequests}
      actions={actions}
    />
  )

  return (
    <ScrollView contentContainerStyle={ts.scrollContent} showsVerticalScrollIndicator={false} refreshControl={refreshControl}>
      {/* Captain action strip */}
      {!offline && myTeam && myTeam.captain_user_id === viewerId && (
        <View style={{ marginBottom: 14 }}>
          <Button label="Invite players" icon="person-add-outline" onPress={actions.onInvite} />
        </View>
      )}

      {canMakeTeams(isCreator, soloMode, freeAgents.length) && (
        <View style={{ marginBottom: 14 }}>
          <Button label={`Make teams from ${freeAgents.length} sign-ups`} icon="shuffle-outline" onPress={onMakeTeams} testID="teams-make-teams" />
        </View>
      )}

      {isCreator && approved.length + pending.length >= 2 && (
        <View style={{ marginBottom: 14 }}>
          <Button label="Set seeds" icon="podium-outline" variant="secondary" onPress={onSetSeeds} testID="set-seeds" />
        </View>
      )}

      {approved.length > 0 && <TeamSectionLabel title="Registered" count={approved.length} />}
      {approved.map(card)}

      {pending.length > 0 && <TeamSectionLabel title="Pending Approval" count={pending.length} />}
      {pending.map(card)}

      {waitlisted.length > 0 && <TeamSectionLabel title="Waitlist" count={waitlisted.length} />}
      {waitlisted.map(card)}

      {freeAgents.length > 0 && <TeamSectionLabel title={soloMode ? 'Signed up solo' : 'Free Agents'} count={freeAgents.length} />}
      {freeAgents.map(card)}

      {teams.length === 0 && (
        <View style={{ alignItems: 'center', paddingVertical: 56 }}>
          <Text style={{ fontSize: theme.font.emoji.xxl, marginBottom: 10 }}>🏐</Text>
          <Text style={{ fontFamily: theme.fonts.display, fontSize: theme.font.size.base, color: theme.colors.subtext }}>No teams yet</Text>
          <Text style={{ fontFamily: theme.fonts.body, fontSize: theme.font.size.smd, color: theme.colors.subtext, marginTop: 4 }}>Be the first to register.</Text>
        </View>
      )}

      {/* Organizer: join requests across all teams */}
      {isCreator && joinRequests.length > 0 && (
        <View style={[ts.card, { marginTop: 8, marginBottom: 0 }]}>
          <Text style={[ts.sectionTitle, { marginBottom: 10 }]}>All Join Requests</Text>
          {joinRequests.map(req => (
            <View key={req.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.smd, color: theme.colors.text }}>{req.requester ? profileDisplayName(req.requester) : 'Unknown'}</Text>
                <Text style={{ fontSize: theme.font.size.xs, color: theme.colors.subtext }}>
                  {req.requester?.skill_level ? SKILL_LEVEL_LABELS[req.requester.skill_level] ?? req.requester.skill_level : ''} → {teams.find(t => t.id === req.team_id)?.name ?? '?'}
                </Text>
              </View>
              <MiniButton label="Approve" tone="accept" onPress={() => actions.onApproveRequest(req)} />
              <MiniButton label="Decline" tone="neutral" onPress={() => actions.onDeclineRequest(req.id)} />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  )
}
