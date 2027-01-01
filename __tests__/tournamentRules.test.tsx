import React from 'react'
import { render } from '@testing-library/react-native'
import { OverviewTab } from '../components/tournament/OverviewTab'
import { TeamsTab } from '../components/tournament/TeamsTab'
import { ExternalProgramCard } from '../components/ExternalProgramCard'
import type { ExternalProgram, Tournament, TournamentTeamWithRoster } from '../types'

/**
 * What the tournament tabs and the outside program card decide (refactor 12/12): who sees the solo
 * sign-up card, Make teams and the "your team" card, what that card calls the team's standing, and
 * what a program card's link says. Pinned on what the screens draw, so moving the rules out of the
 * render code keeps every case.
 */
jest.mock('expo-router', () => ({ useFocusEffect: () => {}, useRouter: () => ({}) }))
jest.mock('../lib/supabase', () => ({ supabase: {} }))

const noop = () => {}
const tournament = (f: Partial<Tournament> = {}) => ({
  id: 't1', title: 'Spring Smash', created_by: 'host', status: 'published', start_date: '2027-03-01T15:00:00Z', format: 'pool_bracket',
  bracket_type: 'single', price: 0, max_teams: 8, min_roster_size: 2, max_roster_size: 4, skill_levels: [], location: 'Gym',
  team_mode: 'captains', team_size: 6, registration_deadline: null, ...f,
}) as unknown as Tournament
const team = (id: string, status: string) => ({
  id, tournament_id: 't1', name: `Team ${id}`, captain_user_id: id, status, is_approved: true, is_paid: false, seed: null, created_at: 'x', members: [],
}) as unknown as TournamentTeamWithRoster
const solo = tournament({ team_mode: 'solo' })
const agents = [team('a', 'free_agent'), team('b', 'free_agent')]

function overview(over: Partial<React.ComponentProps<typeof OverviewTab>>) {
  return render(
    <OverviewTab
      tournament={tournament()} rules={null} prizes={[]} teams={[]} myTeam={null} invites={[]} announcements={[]} isCreator={false} registrationOpen
      withdrawing={false} publishing={false} acceptingInviteId={null} onGoToTeams={noop} onWithdraw={noop} onRegister={noop} onSignUpSolo={noop} signingUp={false}
      onMakeTeams={noop} onAcceptInvite={noop} onDeclineInvite={noop} onAddAnnouncement={noop} onAddPrize={noop} onDeletePrize={noop} onPublish={noop}
      registeredTeams={0} podium={null} teamName={() => 'x'} myResult={null} {...over}
    />,
  )
}
const teamsTab = (over: Partial<React.ComponentProps<typeof TeamsTab>>) => render(
  <TeamsTab teams={[]} myTeam={null} viewerId="me" isCreator registrationOpen joinRequests={[]} actions={{} as never} onSetSeeds={noop} soloMode onMakeTeams={noop} {...over} />,
)

describe('the solo sign-up card', () => {
  it('shows in a solo tournament while sign-ups are open, or once the player is on the list', () => {
    expect(overview({ tournament: solo }).queryByTestId('solo-signup')).not.toBeNull()
    expect(overview({ tournament: solo, registrationOpen: false }).queryByTestId('solo-signup')).toBeNull()
    expect(overview({ tournament: solo, registrationOpen: false, myTeam: agents[0] }).queryByTestId('solo-signup')).not.toBeNull()
  })
  it('goes once the player is on a made team, and never shows in a captains tournament', () => {
    expect(overview({ tournament: solo, myTeam: team('m', 'registered') }).queryByTestId('solo-signup')).toBeNull()
    expect(overview({}).queryByTestId('solo-signup')).toBeNull()
  })
})

describe('Make teams', () => {
  it('shows the organizer 2 or more solo sign-ups, on Overview and Teams', () => {
    expect(overview({ tournament: solo, isCreator: true, teams: agents }).queryByTestId('make-teams')).not.toBeNull()
    expect(overview({ tournament: solo, isCreator: true, teams: agents }).queryByText('2 players signed up')).not.toBeNull()
    expect(teamsTab({ teams: agents }).queryByTestId('teams-make-teams')).not.toBeNull()
  })
  it('not with one sign-up, not to players, not in a captains tournament', () => {
    expect(overview({ tournament: solo, isCreator: true, teams: agents.slice(0, 1) }).queryByTestId('make-teams')).toBeNull()
    expect(overview({ tournament: solo, teams: agents }).queryByTestId('make-teams')).toBeNull()
    expect(overview({ isCreator: true, teams: agents }).queryByTestId('make-teams')).toBeNull()
    expect(teamsTab({ teams: agents.slice(0, 1) }).queryByTestId('teams-make-teams')).toBeNull()
    expect(teamsTab({ teams: agents, isCreator: false }).queryByTestId('teams-make-teams')).toBeNull()
    expect(teamsTab({ teams: agents, soloMode: false }).queryByTestId('teams-make-teams')).toBeNull()
  })
  it('counts only free agents (Teams labels them by mode)', () => {
    expect(teamsTab({ teams: [...agents, team('r', 'registered')] }).queryByText('Make teams from 2 sign-ups')).not.toBeNull()
    expect(teamsTab({ teams: agents, soloMode: false }).queryByText('Free Agents')).not.toBeNull()
    expect(teamsTab({ teams: agents }).queryByText('Signed up solo')).not.toBeNull()
  })
})

describe('the your-team card', () => {
  it('names the team standing', () => {
    expect(overview({ myTeam: team('m', 'registered') }).queryByText('Registered')).not.toBeNull()
    expect(overview({ myTeam: team('m', 'waitlisted') }).queryByText('On the waitlist')).not.toBeNull()
    expect(overview({ myTeam: team('m', 'free_agent') }).queryByText('Registered as a free agent')).not.toBeNull()
  })
  it('not for the organizer, nor for a solo sign-up still on the list', () => {
    expect(overview({ myTeam: team('m', 'registered'), isCreator: true }).queryByText('Manage →')).toBeNull()
    expect(overview({ tournament: solo, myTeam: team('m', 'free_agent') }).queryByText('Manage →')).toBeNull()
    expect(overview({ tournament: solo, myTeam: team('m', 'registered') }).queryByText('Manage →')).not.toBeNull()
  })
})

describe("a program card's link", () => {
  const program = (status: string) => ({
    id: 'p1', kind: 'league', surface: 'indoor', region: 'austin', state: 'TX', series: null, org: 'ACES', title: 'Winter League',
    venue: null, city: 'Lakeview', address: null, format: null, divisions: [], starts_on: '2026-12-01', ends_on: null, weekdays: [],
    registration_opens: null, registration_deadline: null, waitlist_on: null, team_price: null, individual_price: null,
    price_note: null, price_changes_on: null, status, signup_url: 'https://aces.example/winter', source_url: null, checked_at: null,
  }) as unknown as ExternalProgram
  it('signs up while open, and sends to the organizer once closed or full', () => {
    expect(render(<ExternalProgramCard program={program('open')} />).queryByText('Sign up with ACES')).not.toBeNull()
    expect(render(<ExternalProgramCard program={program('closed')} />).queryByText('See it at ACES')).not.toBeNull()
    expect(render(<ExternalProgramCard program={program('full')} />).queryByText('See it at ACES')).not.toBeNull()
  })
})

describe('the rules themselves (hooks/tournament/rules, hooks/programs/rules)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const r = require('../hooks/tournament/rules') as typeof import('../hooks/tournament/rules')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { programSignupLabel } = require('../hooks/programs/rules') as typeof import('../hooks/programs/rules')
  const mixed = [team('a', 'free_agent'), team('r', 'registered'), team('w', 'waitlisted'), team('b', 'free_agent')]
  it('free agents and the solo count', () => {
    expect(r.freeAgentTeams(mixed).map(t => t.id)).toEqual(['a', 'b'])
    expect(r.soloSignupCount(solo, mixed)).toBe(2)
    expect(r.soloSignupCount(tournament(), mixed)).toBe(0)
  })
  it('Make teams at exactly 2, only for an online organizer of a solo tournament', () => {
    expect(r.MAKE_TEAMS_MIN_SIGNUPS).toBe(2)
    expect([r.canMakeTeams(true, true, 2), r.canMakeTeams(true, true, 1), r.canMakeTeams(false, true, 5), r.canMakeTeams(true, false, 5)]).toEqual([true, false, false, false])
  })
  it('which cards show', () => {
    expect([r.showsSoloSignup(solo, null, true), r.showsSoloSignup(solo, null, false), r.showsSoloSignup(solo, agents[0], false), r.showsSoloSignup(solo, team('m', 'registered'), true), r.showsSoloSignup(tournament(), null, true)])
      .toEqual([true, false, true, false, false])
    expect([r.showsMyTeamCard(tournament(), null, false), r.showsMyTeamCard(tournament(), team('m', 'registered'), true), r.showsMyTeamCard(solo, agents[0], false), r.showsMyTeamCard(tournament(), agents[0], false)])
      .toEqual([false, false, false, true])
  })
  it('labels', () => {
    expect(['registered', 'waitlisted', 'free_agent', 'disqualified'].map(s => r.myTeamStatusLabel(s as never))).toEqual(['Registered', 'On the waitlist', 'Registered as a free agent', 'Registered'])
    expect(['open', 'closed', 'full', 'upcoming'].map(status => programSignupLabel({ status, org: 'ACES' } as never))).toEqual(['Sign up with ACES', 'See it at ACES', 'See it at ACES', 'Sign up with ACES'])
  })
})
