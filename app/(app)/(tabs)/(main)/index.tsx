import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react'
import { useRouter } from 'expo-router'
import { Platform, ScrollView, View, TouchableOpacity } from 'react-native'
import type { ViewInstance } from 'react-native'
import { Text } from '../../../../components/ui/Text'
import { RefreshControl } from '../../../../components/RefreshControl'
import { useMonthEvents } from '../../../../hooks/feed/useMonthEvents'
import { useFillFeed } from '../../../../hooks/feed/useFillFeed'
import { useFeedRsvp } from '../../../../hooks/feed/useFeedRsvp'
import { useDocScrollMemory, useDocScrollRefocus } from '../../../../hooks/useDocScrollMemory'
import { useIsNarrowWeb } from '../../../../hooks/useIsNarrowWeb'
import { useFriendsGoing } from '../../../../hooks/useFriendsGoing'
import { MyEventsRail } from '../../../../components/MyEventsRail'
import { EventsHeader } from '../../../../components/events/EventsHeader'
import { HostButton } from '../../../../components/events/HostButton'
import { EventsFeedDesktop } from '../../../../components/events/EventsFeedDesktop'
import { EventsFeedMobile } from '../../../../components/events/EventsFeedMobile'
import { FeedFilterButton, FeedFilterSheet } from '../../../../components/events/FeedFilterSheet'
import { FeedDayPill } from '../../../../components/events/FeedDay'
import { FeedWindowEnd } from '../../../../components/events/FeedWindowEnd'
import { feedWindowEnd, feedWindowLastMonth } from '../../../../utils/feedWindow'
import { FeedEmpty } from '../../../../components/events/FeedEmpty'
import { useExternalPrograms } from '../../../../hooks/useExternalPrograms'
import { normalizeProgramTournaments } from '../../../../utils/feedItems'
import { myStatusFor } from '../../../../hooks/feed/rules'
import { useMyUpcomingEvents } from '../../../../hooks/useMyUpcomingEvents'
import { useKeepMyGames } from '../../../../hooks/useKeepMyGames'
import { useWidgetSync } from '../../../../hooks/useWidgetSync'
import { useEventsNotifications } from '../../../../hooks/useEventsNotifications'
import { BANNERS, BREAKPOINTS, FEED_STALE_NOTICE, TOUR_TARGETS, shared, theme } from '../../../../constants'
import { track } from '../../../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../../../constants/analytics'
import { TourTarget } from '../../../../components/tour/TourTarget'
import { useTourWants } from '../../../../contexts/tour'
import { OneTimeBanner } from '../../../../components/ui'
import { UpdateBanner } from '../../../../components/UpdateBanner'
import { useStoreUpdate } from '../../../../hooks/useStoreUpdate'
import { useFeedRegion } from '../../../../hooks/useFeedCity'
import { useHereLocation } from '../../../../hooks/useHereLocation'
import { regionDistanceUnit } from '../../../../constants/feedRegions'
import { feedDistances, withinKm } from '../../../../utils/distance'
import type { FeedDistance } from '../../../../types/feedRegion'
import { FeedCityPill } from '../../../../components/events/FeedCity'
import type { EventCardRsvpHandler, EventWithDetails, FeedCardContext, FeedFilter, FeedFilterChip, SavedFeedFilter, StoredFeedFilters, SurfaceFilter as SurfaceFilterValue } from '../../../../types'
import { feedDayValue } from '../../../../utils/urlState'
import { toast } from '../../../../lib/toast'
import { Button } from '../../../../components/Button'
import { FeedHostRow, SavedFiltersRow, SavedFilterSheet } from '../../../../components/events/SavedFiltersSlot'
import { useSavedFeedFilters } from '../../../../hooks/useSavedFeedFilters'
import { useMyClubsBrief } from '../../../../hooks/useMyClubsBrief'
import { hostChoices, toggleHost } from '../../../../utils/feedHosts'
import { activeSaved, canNotify, defaultFilterName, hasFilters, MAX_SAVED_FILTERS, newSavedFilterId, updateSavedFilter, withSavedFilter, withoutSavedFilter } from '../../../../utils/savedFeedFilters'
import { gameInFeedRegion } from '../../../../utils/feedRegion'
import { SAVED_FILTER_COPY } from '../../../../constants/copy'
import { buildFeedSections, dotEvents } from '../../../../utils/feedSections'
import { feedFilterButtonLabel, FEED_TYPE_CHIPS } from '../../../../utils/feedFilterLabel'
import { isTestFixtureTitle } from '../../../../utils/testFixtures'
import { isBetaSite } from '../../../../components/BetaSiteBadge'
import { DEFAULT_FEED_FILTERS, feedFiltersNow, loadFeedFilters, saveFeedFilters } from '../../../../utils/feedFilters'
import { useUrlParam } from '../../../../hooks/useUrlParam'
import { useFeedDay } from '../../../../hooks/useFeedDay'
import { feedFirstMonths } from '../../../../utils/feedFirstMonths'
import { VIEW } from '../../../../utils/urlViews'
import { useTabsShell } from '../../../../contexts/tabs'
import { useSession } from '../../../../contexts/session'
import { useRequireSignIn } from '../../../../hooks/useRequireSignIn'
import { SignInButton } from '../../../../components/SignInButton'
import { addMonths } from '../../../../utils/monthKeys'
import { routes } from '../../../../utils/routes'
import { eventLocalDateKey, localDateKey } from '../../../../utils'
import { useToday } from '../../../../hooks/useToday'
import { useAdsEnabled } from '../../../../hooks/useAdsEnabled'
import { useFeedAds } from '../../../../hooks/useFeedAds'
import { planFeedAds } from '../../../../utils/feedAds'
import { HideFeedSheet } from '../../../../components/events/FeedHiding'
import { useFeedHiding } from '../../../../hooks/useFeedHiding'
import { useOutsideSessionSheet } from '../../../../hooks/useOutsideSessionSheet'
import { useProgramSheet } from '../../../../hooks/useProgramSheet'
import { ShareLinkButton } from '../../../../components/ShareLinkButton'
import { buildMarkedDates, monthForIdx, weekForIdx } from '../../../../utils/calendarWeeks'
import { APP_NAME } from '../../../../constants/copy'
import { openPage } from '../../../../lib/openPage'

const EMPTY_FORECASTS = new Map()

// No "Mine" chip: the games a player is going to or hosting are already in the
// "You're signed up" rail above the feed.
const FILTER_CHIPS: FeedFilterChip[] = FEED_TYPE_CHIPS

export default function EventsScreen() {
  const router = useRouter()
  const { events, loading, error, loadMonth, loadMonthSpan, refresh, loadedMonths } = useMonthEvents()
  const { rsvp, isPending: isRsvpPending } = useFeedRsvp()
  // The header's bell and its popup.
  const { pagerBlocked, setTabBarHidden, tabBarHeight, eventsRefreshTick, docScrollActive } = useTabsShell()
  // Native is always the mobile layout; web flips at the sidebar breakpoint.
  const narrowWeb = useIsNarrowWeb(BREAKPOINTS.sidebar)
  const isMobile = Platform.OS !== 'web' || narrowWeb
  // Phones: the bell opens the full inbox. Wider screens: a panel over the feed.
  const notifs = useEventsNotifications({ opensInbox: isMobile })

  const today = useToday()
  // The view is in the URL (`/?type=tournament&surface=sand&day=2026-11-14`, utils/urlViews) so a
  // copied link opens it. A link's filters show for that visit only; without them the
  // filters remembered on this device (utils/feedFilters) are used and written to the address.
  const [chosenFilter, setChosenFilter, typeInLink] = useUrlParam('type', VIEW.feed.type, {
    tab: 'events', fallback: () => feedFiltersNow()?.filter ?? DEFAULT_FEED_FILTERS.filter,
  })
  const [surfaceFilter, setSurfaceFilter, surfaceInLink] = useUrlParam('surface', VIEW.feed.surface, {
    tab: 'events', fallback: () => feedFiltersNow()?.surface ?? DEFAULT_FEED_FILTERS.surface,
  })
  // How far (#709): `?within=10`, remembered with type and surface. It applies, and the sheet
  // offers it, only once the device's location is known this visit (lib/hereLocation).
  const [withinFilter, setWithinFilter, withinInLink] = useUrlParam('within', VIEW.feed.within, {
    tab: 'events', fallback: () => feedFiltersNow()?.within ?? DEFAULT_FEED_FILTERS.within,
  })
  // Clubs and hosts (#557): in the link only (`?club=`), and in saved filters.
  const [hostFilter, setHostFilter] = useUrlParam('club', VIEW.feed.club, { tab: 'events' })
  const feedRegion = useFeedRegion()
  const here = useHereLocation()
  const distanceUnit = regionDistanceUnit(feedRegion)
  // The Distance filter counts only while the location is known; otherwise it is as if Any.
  const within: FeedDistance = here ? withinFilter : 'any'
  // What this player hid from the feed (Settings → Hidden in feed), the ⋯ menu and revealed days.
  const {
    isHiddenForMe, revealedKeys, toggleReveal,
    hideTarget, hideOptionsFor, openHideMenu, closeHideMenu, pickHideOption, unhideItem,
  } = useFeedHiding()
  const [eventsPullRefreshing, setEventsPullRefreshing] = useState(false)
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)
  const { userId: currentUserId, isGuest } = useSession()
  const requireSignIn = useRequireSignIn()
  // "You're going" rail. Derived from events already in memory — no extra query
  // on the happy path, and it re-derives whenever the feed does, so an RSVP made
  // from a feed card lands in the rail without a manual refresh.
  const myUpcoming = useMyUpcomingEvents(events, currentUserId)
  useKeepMyGames(myUpcoming, currentUserId)
  const storeUpdate = useStoreUpdate()
  const activeFilter = chosenFilter

  const filtersTouchedRef = useRef(typeInLink || surfaceInLink || withinInLink)
  useEffect(() => {
    if (filtersTouchedRef.current || feedFiltersNow()) return
    let live = true
    void loadFeedFilters().then(saved => {
      if (!live || filtersTouchedRef.current) return
      setChosenFilter(saved.filter)
      setSurfaceFilter(saved.surface)
      setWithinFilter(saved.within)
    })
    return () => { live = false }
  }, [])

  const selectFilters = useCallback((next: StoredFeedFilters) => {
    filtersTouchedRef.current = true
    track(ANALYTICS_EVENTS.feedFilterChanged, { filter: next.filter, surface: next.surface, from: 'sheet' })
    setChosenFilter(next.filter)
    setSurfaceFilter(next.surface)
    setWithinFilter(next.within)
    saveFeedFilters(next)
  }, [])
  const selectFilter = useCallback((filter: FeedFilter) => selectFilters({ filter, surface: surfaceFilter, within: withinFilter }), [selectFilters, surfaceFilter, withinFilter])
  const selectSurface = useCallback((surface: SurfaceFilterValue) => selectFilters({ filter: chosenFilter, surface, within: withinFilter }), [selectFilters, chosenFilter, withinFilter])
  const selectWithin = useCallback((next: FeedDistance) => selectFilters({ filter: chosenFilter, surface: surfaceFilter, within: next }), [selectFilters, chosenFilter, surfaceFilter])

  const handleRsvp: EventCardRsvpHandler = useCallback(async (eventId, action) => {
    if (!currentUserId) {
      requireSignIn(routes.event(eventId))
      return
    }
    await rsvp({ eventId, action, userId: currentUserId })
  }, [currentUserId, rsvp, requireSignIn])

  // The month immediately after the last loaded month — what to fetch on scroll-to-bottom
  const nextScrollMonth = useMemo(
    () => addMonths(loadedMonths[loadedMonths.length - 1] ?? today.substring(0, 7), 1),
    [loadedMonths, today],
  )

  // The feed shows a month ahead (utils/feedWindow): it loads no month past the window's last day.
  const windowEnd = useMemo(() => feedWindowEnd(today), [today])
  const windowLastMonth = feedWindowLastMonth(today, windowEnd)
  const handleScrollNearBottom = useCallback(() => {
    if (!loading && nextScrollMonth <= windowLastMonth) loadMonth(nextScrollMonth)
  }, [loading, loadMonth, nextScrollMonth, windowLastMonth])

  const handleEventsPullRefresh = useCallback(async () => {
    setEventsPullRefreshing(true)
    try {
      await Promise.all([refresh(), notifs.refetch(true)])
    } finally {
      setEventsPullRefreshing(false)
    }
  }, [refresh, notifs.refetch])

  const blockPager   = useCallback(() => { pagerBlocked.current = true  }, [pagerBlocked])
  const unblockPager = useCallback(() => { pagerBlocked.current = false }, [pagerBlocked])

  // ── Doc-scroll mode (mobile web): the document/body scrolls instead of the
  // inner ScrollView so browser URL bars collapse. Window listener handles
  // load-more (tab-bar hide/show is centralized in the tabs shell).
  const feedContentRef      = useRef<ViewInstance>(null)
  // Wide web: set by EventsFeedDesktop to scroll its list to a picked day.
  const desktopScrollRef    = useRef<((date: string) => void) | null>(null)
  // Narrow web: come back to the same place in the feed after an event page
  // (the browser's back remounts this screen; see hooks/useDocScrollMemory).
  // The whole screen stays hidden until the offset is back, header included (#254).
  const screenRootRef       = useRef<ViewInstance>(null)
  const feedDocLayout       = useDocScrollMemory('tab:events', docScrollActive, feedContentRef, undefined, screenRootRef)
  useDocScrollRefocus('tab:events', docScrollActive, feedContentRef, screenRootRef)

  useEffect(() => {
    if (!docScrollActive || typeof window === 'undefined') return
    const onWindowScroll = () => {
      if (window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 400) {
        handleScrollNearBottom()
      }
    }
    window.addEventListener('scroll', onWindowScroll, { passive: true })
    return () => window.removeEventListener('scroll', onWindowScroll)
  }, [docScrollActive, handleScrollNearBottom])

  // Outside tournaments (Schelagg's programs feed) join the feed on their first day, within the
  // months already loaded so they don't run ahead of infinite scroll. Leagues get their own screen.
  const programs = useExternalPrograms()
  const lastLoadedMonth = loadedMonths[loadedMonths.length - 1] ?? null
  // Under the Tournament filter the list isn't about a day: every upcoming outside tournament shows,
  // however far out, including the ones elsewhere in the state (people travel for those).
  const tournamentsOnly = activeFilter === 'tournament'
  // The week strip hides under Tournament, except while the tour's "Pick a day" step points at it.
  const tourWantsCalendar = useTourWants(TOUR_TARGETS.calendar)
  const showCalendar = !tournamentsOnly || tourWantsCalendar
  const feedEvents = useMemo(() => {
    const rows = tournamentsOnly
      ? [...(programs.data?.tournaments ?? []), ...(programs.data?.elsewhere ?? [])]
      : programs.data?.tournaments ?? []
    const items = normalizeProgramTournaments(rows)
      .filter(e => tournamentsOnly || (!!lastLoadedMonth && eventLocalDateKey(e.event_date).substring(0, 7) <= lastLoadedMonth))
    // Nothing past the window: the Tournament list is the exception, since people plan those further ahead.
    const inWindow = (e: EventWithDetails) => tournamentsOnly || eventLocalDateKey(e.event_date) <= windowEnd
    const all = items.length ? [...events, ...items] : events
    // The beta site leaves out the suites' own rows (#542); the suites run on other builds.
    const hideTestRows = isBetaSite()
    return all.filter(e => inWindow(e) && !(hideTestRows && isTestFixtureTitle(e.title)))
  }, [events, programs.data, lastLoadedMonth, tournamentsOnly, windowEnd])

  const isOwnEvent = useCallback(
    (event: EventWithDetails) => !!currentUserId && myStatusFor(event, currentUserId) !== null,
    [currentUserId],
  )

  const { sections, hiddenItemIds } = useMemo(
    () => buildFeedSections(feedEvents, {
      filter: activeFilter,
      surface: surfaceFilter,
      hosts: hostFilter,
      isOwn: isOwnEvent,
      region: feedRegion,
      isHidden: isHiddenForMe,
      revealed: revealedKeys,
      near: here && within !== 'any' ? { here, km: withinKm(within, distanceUnit) ?? Infinity } : null,
    }),
    [feedEvents, activeFilter, surfaceFilter, hostFilter, isOwnEvent, feedRegion, isHiddenForMe, revealedKeys, here, within, distanceUnit],
  )
  // "6.8 mi" on each card (#709), only while the device's location is known.
  const distances = useMemo(() => feedDistances(feedEvents, here, distanceUnit), [feedEvents, here, distanceUnit])

  // The Filter sheet's Club or host row (#557): read only while the sheet is open (the clubs read
  // stays off the first load), from this city's games.
  const myClubs = useMyClubsBrief(currentUserId ?? null, filterSheetOpen && !!currentUserId)
  const hostChoiceList = useMemo(() => {
    if (!filterSheetOpen && !hostFilter.length) return []
    const here = feedEvents.filter(e => (e._external ? e._external.region === feedRegion : e._program || isOwnEvent(e) || gameInFeedRegion(e, feedRegion)))
    return hostChoices(here, myClubs)
  }, [filterSheetOpen, hostFilter.length, feedEvents, feedRegion, isOwnEvent, myClubs])
  const hostNames = useMemo(() => hostFilter.map(k => hostChoiceList.find(c => c.key === k)?.label ?? ''), [hostFilter, hostChoiceList])
  const currentView = useMemo(() => ({ type: activeFilter, surface: surfaceFilter, hosts: hostFilter, within }), [activeFilter, surfaceFilter, hostFilter, within])
  const narrowed = activeFilter !== 'all' || surfaceFilter !== 'any' || hostFilter.length > 0 || within !== 'any'

  // Saved filters (#557): a row of chips under the pills once one is saved.
  const saved = useSavedFeedFilters()
  const savedActive = activeSaved(saved.list, currentView)
  const [savedSheet, setSavedSheet] = useState<{ mode: 'new' } | { mode: 'edit'; filter: SavedFeedFilter } | null>(null)
  const applySaved = useCallback((f: SavedFeedFilter) => {
    filtersTouchedRef.current = true
    setChosenFilter(f.filters.type)
    setSurfaceFilter(f.filters.surface)
    setWithinFilter(f.filters.within)
    setHostFilter(f.filters.hosts)
    track(ANALYTICS_EVENTS.savedFeedFilter, { action: 'applied', notify: f.notify })
  }, [setChosenFilter, setSurfaceFilter, setWithinFilter, setHostFilter])
  const clearFilters = useCallback(() => {
    selectFilters(DEFAULT_FEED_FILTERS)
    setHostFilter([])
  }, [selectFilters, setHostFilter])
  const startSave = useCallback(() => {
    if (!requireSignIn()) return
    if (saved.list.length >= MAX_SAVED_FILTERS) { toast.show({ message: SAVED_FILTER_COPY.full, variant: 'info' }); return }
    setFilterSheetOpen(false)
    setSavedSheet({ mode: 'new' })
  }, [requireSignIn, saved.list.length])
  const finishSave = useCallback((name: string, notify: boolean) => {
    const sheet = savedSheet
    setSavedSheet(null)
    if (!sheet) return
    if (sheet.mode === 'new') {
      saved.write(list => withSavedFilter(list, { id: newSavedFilterId(), name, notify, filters: currentView }))
      toast.show({ message: SAVED_FILTER_COPY.saved(name), variant: 'success' })
      track(ANALYTICS_EVENTS.savedFeedFilter, { action: 'saved', notify })
    } else {
      saved.write(list => updateSavedFilter(list, sheet.filter.id, { name, notify }))
      track(ANALYTICS_EVENTS.savedFeedFilter, { action: 'renamed', notify })
    }
  }, [savedSheet, saved, currentView])
  const deleteSaved = useCallback(() => {
    const sheet = savedSheet
    setSavedSheet(null)
    if (sheet?.mode !== 'edit') return
    saved.write(list => withoutSavedFilter(list, sheet.filter.id))
    track(ANALYTICS_EVENTS.savedFeedFilter, { action: 'deleted', notify: sheet.filter.notify })
  }, [savedSheet, saved])

  // The picked day, the calendar pages, and scrolling the feed to a day.
  const {
    selectedDate, rangeEnd, curWeekPage, curMonthPage, selectDate, selectRange,
    goPrevWeek, goNextWeek, goToday, goPrevMonth, goNextMonth, sectionListRef, pickedDayRef, feedHeaderRef,
  } = useFeedDay({ today, sections, docScrollActive, desktopScrollRef })

  // The month(s) the week strip is showing: a week can straddle two months.
  const visibleMonths = useMemo((): string[] => {
    const weekStart = weekForIdx(curWeekPage)
    const weekEnd   = new Date(weekStart.getTime() + 6 * 86_400_000)
    const m1 = localDateKey(weekStart).substring(0, 7)
    const m2 = localDateKey(weekEnd).substring(0, 7)
    return m1 === m2 ? [m1] : [m1, m2]
  }, [curWeekPage])

  // Load months as the user navigates the calendar
  useEffect(() => {
    visibleMonths.forEach(m => { loadMonth(m) })
  }, [visibleMonths, loadMonth])

  // On desktop, the week's months through the current month plus 3, so the grid isn't sparse.
  // One range query: the hook batches months requested in the same tick, and the page's own
  // early request (utils/feedFirstSpan) asks for exactly this span, so the app adopts it.
  useEffect(() => {
    if (isMobile) return
    const months = feedFirstMonths(new Date(`${today}T12:00:00`), true)
    loadMonthSpan(months[0], months[months.length - 1])
  }, [isMobile, loadMonthSpan, today])

  // Force-reload visible months after create/edit (cached data stays on screen meanwhile).
  // Focus/foreground refetch-when-stale and the signed-in-user change live in the hook.
  useEffect(() => {
    if (eventsRefreshTick > 0) {
      visibleMonths.forEach(m => { loadMonth(m, true) })
    }
  }, [eventsRefreshTick]) // eslint-disable-line react-hooks/exhaustive-deps

  // "Ana and 2 friends going" on cards (#15): one RPC for the loaded RSVP-able events.
  const friendEventIds = useMemo(() => events.filter(e => !e._external && !e._isTournament).map(e => e.id), [events])
  const friendsGoing = useFriendsGoing(friendEventIds)

  // An outside session's details (#348): `?session=<id>` in the address, so a shared link opens it.
  const outside = useOutsideSessionSheet({ events, onHide: openHideMenu })
  // An outside tournament's details (#395): `?program=<id>`.
  const programSheet = useProgramSheet('feed', { events, onHide: openHideMenu })

  const railNode = (
    <MyEventsRail
      items={myUpcoming}
      onPressEvent={eventId => openPage(router, routes.event(eventId))}
      inset={isMobile ? theme.spacing.lg : 0}
    />
  )

  // The home screen widget (iPhone): your next game and today's games near you, without what you hid.
  useWidgetSync(events, myUpcoming, !loading, hiddenItemIds)
  // Calendar dots are the feed's own days (Dec 7 2026: the dots counted games before the Type and
  // Surface filters, so days with nothing in the feed had a dot). Hidden items never dot a day,
  // even on a day whose hidden items are shown. `__tests__/feedDots.test.ts` holds the two equal.
  const markedDates = useMemo(() => buildMarkedDates(dotEvents(sections, hiddenItemIds), selectedDate, rangeEnd), [sections, hiddenItemIds, selectedDate, rangeEnd])
  // A picked range lists only its days (the dots above still cover every day, so the calendar can pick others).
  const shownSections = useMemo(() => (rangeEnd ? sections.filter(s => s.date >= selectedDate && s.date <= rangeEnd) : sections), [sections, selectedDate, rangeEnd])

  // Flatten all events from sections for desktop grid layout
  const allEvents = useMemo(() => shownSections.flatMap(s => s.data), [shownSections])
  // Too few games to scroll: the next month loads by itself, up to the window's end.
  const filling = useFillFeed({ shown: allEvents.length, loading, failed: !!error, nextMonth: nextScrollMonth, lastMonth: windowLastMonth, loadMonth })
  // "Next up" links to an event or tournament page, so it skips what runs elsewhere: sessions at
  // other venues and outside tournaments (their `program:` ids have no page here).
  const nextClubEvent = useMemo(() => allEvents.find(e => !e._external && !e._program), [allEvents])
  const openNextUp = useCallback(() => {
    if (nextClubEvent) openPage(router, nextClubEvent._isTournament ? routes.tournament(nextClubEvent.id) : routes.event(nextClubEvent.id))
  }, [nextClubEvent, router])

  // Ads: everything goes through useAdsEnabled + planFeedAds; the render paths
  // below only ask "is this sponsored?" and "what follows this item?".
  const showAds = useAdsEnabled()
  const feedAds = useFeedAds(showAds)
  const adPlan = useMemo(() => planFeedAds(allEvents, feedAds, showAds), [allEvents, feedAds, showAds])
  // Weather chips stay on the event page (ForecastRow), not feed cards (#423): one less request per court.
  const forecasts = EMPTY_FORECASTS
  const sponsoredIds = useMemo(() => new Set(showAds ? feedAds?.sponsoredEventIds ?? [] : []), [showAds, feedAds])

  // Share appears once the view is more than the plain feed: a filter or a day other than today.
  const viewFiltered = narrowed || selectedDate !== today || !!rangeEnd
  const shareButton = viewFiltered ? (
    <ShareLinkButton
      path={routes.events({ type: activeFilter, surface: surfaceFilter, within, club: hostFilter, day: feedDayValue(selectedDate, rangeEnd, today) })}
      title={`Volleyball games on ${APP_NAME}`}
      screen="events"
      filtered
      testID="events-share-button"
    />
  ) : null
  // Guests sign in from the top bar on wide web, and from here on phones (v2, #470).
  const accountButton = isGuest ? (isMobile ? <SignInButton /> : null) : notifs.button
  const headerRight = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
      {shareButton}
      {accountButton}
      <HostButton wide={!isMobile} quiet={isGuest && isMobile} />
    </View>
  )
  // Search (#176): games, places, hosts and clubs. A pill under the title on phones.
  const openSearch = useCallback(() => router.push(routes.search()), [router])

  // A refresh failed while older events are on screen (cache or last visit's
  // saved feed): say so rather than silently showing what may be out of date.
  const staleNotice = error && events.length > 0 ? (
    <TouchableOpacity
      onPress={() => void refresh()}
      accessibilityRole="button"
      accessibilityLabel={FEED_STALE_NOTICE}
      style={[shared.feedStaleNotice, isMobile && shared.feedStaleNoticeMobile]}
    >
      <Text style={shared.feedStaleNoticeText}>{FEED_STALE_NOTICE}</Text>
    </TouchableOpacity>
  ) : null

  const filterChips = (
    <>
      <UpdateBanner update={storeUpdate.update} onDismiss={storeUpdate.dismiss} style={isMobile ? shared.feedStaleNoticeMobile : undefined} />
      <OneTimeBanner banner={BANNERS.austinPilot} style={isMobile ? shared.feedStaleNoticeMobile : undefined} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.sm,
          paddingHorizontal: isMobile ? theme.spacing.lg : 0,
          marginBottom: theme.spacing.sm,
          flexWrap: 'wrap',
        }}
      >
        <FeedCityPill />
        <FeedDayPill today={today} selectedDate={selectedDate} rangeEnd={rangeEnd} markedDates={markedDates} onSelect={selectDate} onSelectRange={selectRange} />
        <TourTarget id={TOUR_TARGETS.feedFilters}>
          <FeedFilterButton
            filter={activeFilter}
            surface={surfaceFilter}
            labelOverride={feedFilterButtonLabel(activeFilter, surfaceFilter, hostNames, { value: within, unit: distanceUnit })}
            onPress={() => setFilterSheetOpen(true)}
          />
        </TourTarget>
      </View>
      {!isGuest ? (
        <SavedFiltersRow
          list={saved.list}
          activeId={savedActive?.id ?? null}
          onApply={applySaved}
          onClear={clearFilters}
          onManage={f => setSavedSheet({ mode: 'edit', filter: f })}
          inset={isMobile ? theme.spacing.lg : 0}
        />
      ) : null}
      {staleNotice}
    </>
  )

  // Shown in place of the cards when the (filtered) feed is empty. An error
  // only counts when there's nothing loaded at all: with data cached, a failed
  // refetch keeps it on screen.
  const feedEmpty = (
    <FeedEmpty
      // Under Tournament most rows are outside tournaments: keep the spinner until they've loaded too,
      // rather than saying nothing matches the filter.
      loading={loading || filling || (tournamentsOnly && programs.isLoading && !programs.data)}
      error={events.length === 0 ? error : null}
      onRetry={() => void refresh()}
      filterActive={narrowed}
      isGuest={isGuest}
      onClearFilter={clearFilters}
    />
  )

  const refreshControl = (
    <RefreshControl refreshing={eventsPullRefreshing} onRefresh={() => void handleEventsPullRefresh()} tintColor={theme.colors.primary} />
  )

  const cards = useMemo((): FeedCardContext => ({
    currentUserId, onRsvp: handleRsvp, isRsvpPending, forecasts, friendsGoing, sponsoredIds, adPlan, hiddenItemIds,
    onMore: openHideMenu, onUnhide: unhideItem, onOpenSession: outside.openSession, onOpenProgram: programSheet.openProgram, distances,
  }), [currentUserId, handleRsvp, isRsvpPending, forecasts, friendsGoing, sponsoredIds, adPlan, hiddenItemIds, openHideMenu, unhideItem, outside.openSession, programSheet.openProgram, distances])

  const overlays = (
    <>
      {notifs.popup}
      {outside.sheet}
      {programSheet.sheet}
      <FeedFilterSheet
        visible={filterSheetOpen}
        onDismiss={() => setFilterSheetOpen(false)}
        chips={FILTER_CHIPS}
        activeFilter={activeFilter}
        onSelectFilter={selectFilter}
        surfaceFilter={surfaceFilter}
        onSelectSurface={selectSurface}
        leaguesCount={programs.data?.leagues.length ?? 0}
        onPressLeagues={() => router.push(routes.leagues())}
        onPressTournaments={() => router.push(routes.tournaments())}
        matchCount={allEvents.length}
        hasActiveFilters={narrowed}
        distance={here ? { value: within, unit: distanceUnit, onSelect: selectWithin } : null}
        onClear={clearFilters}
        extraSection={(
          <>
            <FeedHostRow choices={hostChoiceList} picked={hostFilter} onToggle={key => { filtersTouchedRef.current = true; setHostFilter(toggleHost(hostFilter, key)) }} />
            <Button label={SAVED_FILTER_COPY.save} variant="ghost" icon="bookmark-outline" disabled={!hasFilters(currentView) || !!savedActive} onPress={startSave} needsConnection="label" testID="feed-filter-save" />
          </>
        )}
      />
      <SavedFilterSheet
        visible={!!savedSheet}
        mode={savedSheet?.mode ?? 'new'}
        initialName={savedSheet?.mode === 'edit' ? savedSheet.filter.name : defaultFilterName(currentView, hostChoiceList, distanceUnit)}
        initialNotify={savedSheet?.mode === 'edit' ? savedSheet.filter.notify : false}
        canNotify={canNotify(savedSheet?.mode === 'edit' ? savedSheet.filter.filters : currentView)}
        onSave={finishSave}
        onDelete={savedSheet?.mode === 'edit' ? deleteSaved : undefined}
        onDismiss={() => setSavedSheet(null)}
      />
      <HideFeedSheet
        visible={!!hideTarget}
        itemTitle={hideTarget?.title}
        options={hideOptionsFor}
        onPick={pickHideOption}
        onDismiss={closeHideMenu}
      />
    </>
  )

  // Loaded through the window's last day: the striped end shows nothing comes after.
  const windowEndReached = !tournamentsOnly && !rangeEnd && !loading && shownSections.length > 0 && loadedMonths.includes(windowLastMonth)

  const layoutProps = {
    sections: shownSections, today, loading, cards, onToggleReveal: toggleReveal, refreshControl, onNearBottom: handleScrollNearBottom,
    filterChips, cityPill: <FeedCityPill />, rail: railNode, feedEmpty, overlays, showCalendar, selectedDate, markedDates, onSelectDate: selectDate,
    windowEnd, feedEnd: windowEndReached ? <FeedWindowEnd lastDay={windowEnd} /> : null,
  }

  if (!isMobile) {
    return (
      <EventsFeedDesktop
        {...layoutProps}
        header={<EventsHeader wide right={headerRight} />}
        revealedKeys={revealedKeys}
        scrollToDayRef={desktopScrollRef}
        calendarLabel={!tournamentsOnly}
        month={monthForIdx(curMonthPage)}
        onPrevMonth={goPrevMonth}
        onNextMonth={goNextMonth}
        nextUp={nextClubEvent}
        onPressNextUp={openNextUp}
      />
    )
  }

  return (
    <EventsFeedMobile
      {...layoutProps}
      headerRight={headerRight}
      onSearch={openSearch}
      curWeekPage={curWeekPage}
      onPrevWeek={goPrevWeek}
      onNextWeek={goNextWeek}
      onToday={goToday}
      docScrollActive={docScrollActive}
      tabBarHeight={tabBarHeight}
      onHeaderTouchStart={blockPager}
      onHeaderTouchEnd={unblockPager}
      onScrollTabBar={setTabBarHidden}
      feedDocLayout={feedDocLayout}
      screenRootRef={screenRootRef}
      feedContentRef={feedContentRef}
      sectionListRef={sectionListRef}
      pickedDayRef={pickedDayRef}
      feedHeaderRef={feedHeaderRef}
    />
  )
}
