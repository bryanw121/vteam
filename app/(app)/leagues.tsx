import React, { useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Text } from '../../components/ui/Text'
import { Stack, useRouter } from 'expo-router'
import { shared, theme } from '../../constants'
import { RefreshControl } from '../../components/RefreshControl'
import { ScreenContainer, ScreenHeader, ScreenState } from '../../components/ui'
import { useFreeAgentCounts } from '../../hooks/useFreeAgents'
import { ProgramSection } from '../../components/programs/ProgramSection'
import { useExternalPrograms } from '../../hooks/useExternalPrograms'
import { useProgramSheet } from '../../hooks/useProgramSheet'
import { useToday } from '../../hooks/useToday'
import { byHost, programUrgency } from '../../utils/externalPrograms'
import { ShareLinkButton } from '../../components/ShareLinkButton'
import { useUrlParam } from '../../hooks/useUrlParam'
import { VIEW } from '../../utils/urlViews'
import { ProgramHostChips } from '../../components/programs/ProgramHostChips'
import { routes } from '../../utils/routes'
import { PROGRAMS_SOURCE_NOTE } from '../../constants/copy'
import { navigateBack } from '../../lib/backNav'
import { APP_NAME } from '../../constants/copy'

/**
 * Leagues around town open for sign-up, from Schelagg's programs feed (ACES, Austin Sports &
 * Social Club, Meanwhile, Reclub…): soonest deadline first, each linking to the organizer's
 * sign-up. Guests see it too. No RSVP here: these aren't vteam events.
 */
export default function LeaguesScreen() {
  const router = useRouter()
  const today = useToday()
  const programs = useExternalPrograms()
  // A league's sheet (#395): `?program=<id>`, what sharing one sends.
  const programSheet = useProgramSheet('leagues')
  const [refreshing, setRefreshing] = useState(false)
  const all = programs.data?.leagues ?? []
  const freeAgentCounts = useFreeAgentCounts(all.map(p => p.id))
  // The organizer chip is in the URL (`?host=ACES`); one no longer listed shows everyone.
  const [hostParam, setHostParam] = useUrlParam('host', VIEW.leagues.host)
  const host = hostParam || null
  const setHost = (next: string | null) => setHostParam(next ?? '')
  const leagues = useMemo(() => byHost(all, host), [all, host])

  const groups = useMemo(() => {
    const open = leagues.filter(p => p.status === 'open' || p.status === 'waitlist' || p.status == null)
    const soon = open.filter(p => programUrgency(p, today))
    return { soon, open: open.filter(p => !soon.includes(p)), later: leagues.filter(p => !open.includes(p)) }
  }, [leagues, today])

  async function refresh() {
    setRefreshing(true)
    try { await programs.refetch({ force: true }) } finally { setRefreshing(false) }
  }

  return (
    <View style={shared.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenContainer>
        <ScreenHeader
          title="Leagues"
          safeTop
          onBack={() => (navigateBack(router, routes.app()))}
          right={(
            <ShareLinkButton
              path={routes.leagues({ host: hostParam })}
              title={`Volleyball leagues open for sign-up, on ${APP_NAME}`}
              screen="leagues"
              filtered={!!host}
              testID="leagues-share-button"
            />
          )}
        />
        <ScreenState
          loading={programs.isLoading}
          ready={!!programs.data}
          error={programs.error && !programs.data ? "Couldn't load leagues." : null}
          onRetry={() => { void programs.refetch({ force: true }) }}
          empty={all.length === 0}
          emptyIcon="calendar-outline"
          emptyTitle="No leagues open for sign-up"
          emptyBody="Organizers post new seasons every month or two. This checks their sign-up pages twice a day."
        >
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.xl }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void refresh() }} tintColor={theme.colors.primary} />}
          >
            <ProgramHostChips programs={all} host={host} onSelect={setHost} />
            <ProgramSection title="Closing this week" programs={groups.soon} freeAgentCounts={freeAgentCounts} onOpen={programSheet.openProgram} hot testID="leagues-soon" />
            <ProgramSection title="Open" programs={groups.open} freeAgentCounts={freeAgentCounts} onOpen={programSheet.openProgram} testID="leagues-open" />
            <ProgramSection title="Not open yet, full or closed" programs={groups.later} freeAgentCounts={freeAgentCounts} onOpen={programSheet.openProgram} testID="leagues-later" />
            <Text style={[shared.caption, { marginTop: theme.spacing.lg }]}>{PROGRAMS_SOURCE_NOTE}</Text>
          </ScrollView>
        </ScreenState>
      </ScreenContainer>
      {programSheet.sheet}
    </View>
  )
}
