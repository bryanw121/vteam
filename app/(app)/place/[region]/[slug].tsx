import React, { useEffect, useRef, useState } from 'react'
import { Platform, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { BackButton, DayHeader, ScreenContainer, ScreenState } from '../../../../components/ui'
import { DocScrollView } from '../../../../components/DocScrollView'
import { RefreshControl } from '../../../../components/RefreshControl'
import { EventCard } from '../../../../components/EventCard'
import { ExternalProgramCard } from '../../../../components/ExternalProgramCard'
import { ExternalSessionCard } from '../../../../components/ExternalSessionCard'
import { ShareLinkButton } from '../../../../components/ShareLinkButton'
import { PlaceHeader } from '../../../../components/place/PlaceHeader'
import { UsualWeekCard } from '../../../../components/place/UsualWeekCard'
import { useSession } from '../../../../contexts/session'
import { useHereLocation } from '../../../../hooks/useHereLocation'
import { useIsNarrowWeb } from '../../../../hooks/useIsNarrowWeb'
import { useOutsideSessionSheet } from '../../../../hooks/useOutsideSessionSheet'
import { usePlace } from '../../../../hooks/place/usePlace'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { navigateBack } from '../../../../lib/backNav'
import { openInMaps } from '../../../../lib/openInMaps'
import { track } from '../../../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../../../constants/analytics'
import { placeStyles } from '../../../../components/place/placeStyles'
import { PLACE_COPY } from '../../../../constants/placeCopy'
import { regionDistanceUnit } from '../../../../constants/feedRegions'
import { shared, theme } from '../../../../constants'
import { cityToday, regionTimeZone, setCityTimeZone } from '../../../../utils/cityTime'
import { dayLabel } from '../../../../utils'
import { programPath } from '../../../../utils/outsideShare'
import { cleanPlaceSlug, placeLine, placeTown } from '../../../../utils/place'
import { routes, toRoute } from '../../../../utils/routes'
import { openTab } from '../../../../lib/openTab'

/**
 * A place to play (#724): its usual week, what's on there by day (sessions and vteam games), and
 * leagues and tournaments there. Public; opened from a session's sheet, Search or a link. Everything
 * about it (city, zone, distance unit) comes from its region, so a new city needs nothing here.
 */
export default function PlaceScreen() {
  const params = useLocalSearchParams<{ region: string; slug: string; from?: string }>()
  const region = String(params.region ?? '')
  const slug = cleanPlaceSlug(params.slug)
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { userId } = useSession()
  const here = useHereLocation()
  const { place, isLoading, error, refetch } = usePlace(region, slug)
  const narrowWeb = useIsNarrowWeb()
  const wide = Platform.OS === 'web' && !narrowWeb
  const [refreshing, setRefreshing] = useState(false)
  const outside = useOutsideSessionSheet({ sessions: place?.sessions, inUrl: false, source: 'place', placeLink: false })
  // The place's own clock, as useFeedCity does for the feed: set during render, so the cards below use it.
  setCityTimeZone(regionTimeZone(region))
  const today = cityToday()

  const counted = useRef('')
  useEffect(() => {
    if (!place || counted.current === `${region}/${slug}`) return
    counted.current = `${region}/${slug}`
    track(ANALYTICS_EVENTS.placeOpened, { region, games: place.count, from: params.from === 'session' || params.from === 'search' ? params.from : 'link' })
  }, [place, region, slug, params.from])

  async function refresh() {
    setRefreshing(true)
    try { await refetch({ force: true }) } finally { setRefreshing(false) }
  }

  const name = place?.name ?? null
  const about = place && name ? (
    <>
      <PlaceHeader
        name={name}
        line={placeLine(placeTown(name, place.city), place.at, here, regionDistanceUnit(region), place.surfaces)}
        onDirections={() => openInMaps([name, placeTown(name, place.city)].filter(Boolean).join(', '))}
      />
      <UsualWeekCard week={place.week} />
    </>
  ) : null

  const games = place ? (
    <View testID="place-games">
      {place.days.map(day => (
        <View key={day.date}>
          <DayHeader label={dayLabel(day.date, today)} count={day.items.length} testID={`place-day-${day.date}`} />
          {day.items.map(e => (e._external
            ? <ExternalSessionCard key={e.id} session={e._external} onOpen={outside.openSession} hideDate hideVenue />
            : <EventCard key={e.id} event={e} currentUserId={userId ?? undefined} underDayHeader hosted />))}
        </View>
      ))}
      {place.programs.length > 0 ? (
        <View testID="place-programs">
          <DayHeader label={PLACE_COPY.programs} />
          {place.programs.map(p => <ExternalProgramCard key={p.id} program={p} compact onOpen={x => router.push(toRoute(programPath(x)))} />)}
        </View>
      ) : null}
    </View>
  ) : null

  return (
    <View style={shared.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenContainer>
        <View style={[placeStyles.placeBar, { paddingTop: insets.top + theme.spacing.sm }]}>
          <BackButton onPress={() => navigateBack(router, routes.events())} variant="pill" testID="screen-header-back" />
          {name ? <ShareLinkButton path={routes.place(region, slug)} title={name} screen="place" testID="place-share" /> : null}
        </View>
        <DocScrollView
          docScroll={false}
          memoryKey={`place:${region}/${slug}`}
          style={{ flex: 1 }}
          contentContainerStyle={placeStyles.placeScroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.colors.primary} />}
        >
          <ScreenState
            loading={isLoading && !place}
            ready={!!place}
            error={error && !place ? PLACE_COPY.error : null}
            onRetry={() => void refetch({ force: true })}
            empty={!slug || (!!place && place.count === 0 && place.programs.length === 0)}
            emptyIcon="location-outline"
            emptyTitle={PLACE_COPY.empty}
            emptyActionLabel={PLACE_COPY.allGames}
            onEmptyAction={() => openTab(router, routes.events(), 'push')}
          >
            {wide ? (
              <View style={placeStyles.placeColumns}>
                <View style={placeStyles.placeAside}>{about}</View>
                <View style={{ flex: 1, minWidth: 0 }}>{games}</View>
              </View>
            ) : <>{about}{games}</>}
          </ScreenState>
        </DocScrollView>
      </ScreenContainer>
      {outside.sheet}
    </View>
  )
}
