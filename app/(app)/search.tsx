import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Platform, ScrollView, TouchableOpacity, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput } from '../../components/ui/Text'
import { Chip, DayHeader, EmptyState, ScreenContainer, ScreenHeader, Spinner } from '../../components/ui'
import { EventCard } from '../../components/EventCard'
import { ExternalProgramCard } from '../../components/ExternalProgramCard'
import { ExternalSessionCard } from '../../components/ExternalSessionCard'
import { SearchRow } from '../../components/search/SearchRow'
import { SearchSection } from '../../components/search/SearchSection'
import { shared, theme } from '../../constants'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { useSession } from '../../contexts/session'
import { useNeedsConnection } from '../../hooks/useNeedsConnection'
import { useSearch } from '../../hooks/useSearch'
import { gamesByTime, peopleNamed, programsNamed } from '../../hooks/search/rules'
import { useExternalPrograms } from '../../hooks/useExternalPrograms'
import { useProgramSheet } from '../../hooks/useProgramSheet'
import { useSilencedUserIds } from '../../hooks/useSilencedUsers'
import { useRecentSearches } from '../../hooks/useRecentSearches'
import { useFeedRegion } from '../../hooks/useFeedCity'
import { useUrlParam } from '../../hooks/useUrlParam'
import { useOutsideSessionSheet } from '../../hooks/useOutsideSessionSheet'
import { track } from '../../lib/analytics'
import { noteSearchTerm, SEARCH_TERM_SETTLE_MS } from '../../lib/searchTerms'
import { dayLabel, groupByDay, profileDisplayName } from '../../utils'
import { cityToday } from '../../utils/cityTime'
import { routes } from '../../utils/routes'
import { openTab } from '../../lib/openTab'
import { hitSquare } from '../../utils/hitArea'
import { VIEW } from '../../utils/urlViews'
import { placesNamed } from '../../utils/place'
import { SEARCH_MAX_CHARS, isSearchable, searchResultCount } from '../../utils/search'
import type { SearchScope } from '../../types'
import { navigateBack } from '../../lib/backNav'
import { NEEDS_CONNECTION_COPY, SEARCH_COPY, searchPrompt } from '../../constants/copy'
import { openPage } from '../../lib/openPage'

/**
 * Search (#176, #730): upcoming games (vteam and other venues) by day, leagues and tournaments,
 * players (guests: hosts with upcoming games), places and clubs; signed-in players can also search
 * their own past games. Each kind shows three, then "See all".
 * Public. The query and scope are in the URL (`/search?q=zilker`), so a link
 * opens the same search and Back restores it.
 */
export default function SearchScreen() {
  const router = useRouter()
  const { userId } = useSession()
  const today = cityToday()
  const region = useFeedRegion()
  const [qParam, setQParam] = useUrlParam('q', VIEW.search.q)
  const [scopeParam, setScopeParam] = useUrlParam('scope', VIEW.search.scope)
  const scope: SearchScope = userId ? scopeParam : 'upcoming'
  const [text, setText] = useState(qParam)
  const search = useSearch(text, scope, region)
  // An outside session opens its sheet here too (#348); not in the address (search's own params are).
  const outside = useOutsideSessionSheet({ sessions: search.data?.external, inUrl: false, source: 'search' })
  const { recent, remember, clear } = useRecentSearches()
  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null)
  const results = search.data
  // Offline (#556): a search still in the cache shows; any other says it needs a connection, and runs by itself once back.
  const offline = useNeedsConnection()
  // Leagues and tournaments (#730): the list Leagues shows, read once for every screen; opens the same sheet.
  const allPrograms = useExternalPrograms()
  const programSheet = useProgramSheet('search')
  const { silencedUserIds } = useSilencedUserIds()
  const past = scope === 'mine_past'
  const places = useMemo(() => (results ? placesNamed(results.external, search.q) : []), [results, search.q])
  const games = useMemo(() => (results ? gamesByTime(results.events, results.external, past) : []), [results, past])
  const perDay = useMemo(() => new Map(groupByDay(games).map(d => [d.date, d.items.length])), [games])
  const programs = useMemo(() => (past ? [] : programsNamed(allPrograms.data, search.q)), [past, allPrograms.data, search.q])
  const people = useMemo(() => (results ? peopleNamed(results.hosts, results.players, silencedUserIds) : []), [results, silencedUserIds])
  // Everything at once: results wait for the leagues list too, so nothing moves under a finger.
  const found = search.enabled && !!results && !allPrograms.isLoading
  const total = found ? searchResultCount({ games, programs, people, clubs: results.clubs }) : 0

  // A link or Back with ?q= fills the box.
  useEffect(() => { if (qParam && qParam !== text.trim()) setText(qParam) }, [qParam]) // eslint-disable-line react-hooks/exhaustive-deps

  // The settled text goes into the address (replace, not push), and is counted once per search.
  useEffect(() => {
    if (search.q !== qParam) setQParam(search.q)
  }, [search.q]) // eslint-disable-line react-hooks/exhaustive-deps
  const counted = useRef('')
  useEffect(() => {
    if (!found) return
    const key = `${scope}:${search.q.toLowerCase()}`
    if (counted.current === key) return
    counted.current = key
    track(ANALYTICS_EVENTS.searchSubmitted, { len: search.q.length, scope, results: total })
    // The words only once they've been still for a moment, so half-typed words aren't kept (#574).
    const q = search.q
    const t = setTimeout(() => noteSearchTerm(q, { scope, region, results: total }), SEARCH_TERM_SETTLE_MS)
    return () => clearTimeout(t)
  }, [found, search.q, scope]) // eslint-disable-line react-hooks/exhaustive-deps

  // Desktop web: `/` focuses the box, Esc clears it.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      if (e.key === '/' && !typing) { e.preventDefault(); inputRef.current?.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  function choose(q: string) {
    setText(q)
    remember(q)
  }

  /** Opening a result (or leaving with results on screen) remembers what found it. */
  function opened() {
    if (search.enabled) remember(search.q)
  }
  const lastFound = useRef('')
  lastFound.current = search.enabled && total > 0 ? search.q : ''
  useEffect(() => () => { if (lastFound.current) remember(lastFound.current) }, [remember])

  const showRecent = !isSearchable(text) && recent.length > 0

  return (
    <View style={shared.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenContainer>
        <ScreenHeader
          title="Search"
          safeTop
          onBack={() => (navigateBack(router, routes.app()))}
        />
        <View style={{ paddingHorizontal: theme.spacing.lg, gap: theme.spacing.sm }}>
          <View style={shared.searchField}>
            <Ionicons name="search-outline" size={18} color={theme.colors.subtext} />
            <TextInput
              ref={inputRef}
              value={text}
              onChangeText={setText}
              onSubmitEditing={() => { if (isSearchable(text)) remember(text) }}
              placeholder={searchPrompt(!userId)}
              placeholderTextColor={theme.colors.subtext}
              style={shared.searchFieldInput}
              autoFocus
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              maxLength={SEARCH_MAX_CHARS}
              accessibilityLabel="Search"
              testID="search-input"
              onKeyPress={e => { if (Platform.OS === 'web' && (e.nativeEvent as { key?: string }).key === 'Escape') setText('') }}
            />
            {text ? (
              <TouchableOpacity onPress={() => { setText(''); inputRef.current?.focus() }} hitSlop={12} style={hitSquare(18)} accessibilityRole="button" accessibilityLabel="Clear search" testID="search-clear">
                <Ionicons name="close-circle" size={18} color={theme.colors.subtext} />
              </TouchableOpacity>
            ) : null}
          </View>
          {userId ? (
            <View style={shared.chipRowWrap} role="radiogroup" aria-label="What to search">
              <Chip label="Upcoming" role="radio" active={scope === 'upcoming'} onPress={() => setScopeParam('upcoming')} testID="search-scope-upcoming" />
              <Chip label="Past games I played" role="radio" active={scope === 'mine_past'} onPress={() => setScopeParam('mine_past')} testID="search-scope-mine_past" />
            </View>
          ) : null}
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.xl }} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
          {showRecent ? (
            <View testID="search-recent" style={{ marginTop: theme.spacing.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={shared.subheading}>Recent</Text>
                <TouchableOpacity onPress={clear} hitSlop={12} accessibilityRole="button">
                  <Text style={shared.emptyStateAction}>Clear</Text>
                </TouchableOpacity>
              </View>
              {recent.map(r => (
                <TouchableOpacity key={r} onPress={() => choose(r)} style={shared.searchRecentRow} accessibilityRole="button" accessibilityLabel={`Search ${r}`}>
                  <Ionicons name="time-outline" size={16} color={theme.colors.subtext} />
                  <Text style={shared.body} numberOfLines={1}>{r}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {!isSearchable(text) && !showRecent && !offline ? (
            <EmptyState icon="search-outline" title={searchPrompt(!userId)} testID="search-start" />
          ) : null}

          {search.enabled && !found && !search.error && !offline ? <View style={{ paddingVertical: theme.spacing.xl }}><Spinner label="Searching" /></View> : null}

          {offline && !found && !showRecent ? (
            <EmptyState icon="cloud-offline-outline" title={NEEDS_CONNECTION_COPY.search} body={NEEDS_CONNECTION_COPY.hint} testID="search-needs-connection" />
          ) : null}

          {search.error && !results && !offline ? (
            <EmptyState icon="cloud-offline-outline" title="Couldn't search right now." actionLabel="Try again" onAction={() => { void search.refetch({ force: true }) }} testID="search-error" />
          ) : null}

          {found && total === 0 && !search.settling ? (
            <EmptyState icon="search-outline" title={SEARCH_COPY.nothing(search.q)} actionLabel={SEARCH_COPY.allGames} onAction={() => openTab(router, routes.events(), 'push')} testID="search-empty" />
          ) : null}

          {results && found ? (
            <React.Fragment key={`${scope}:${search.q}`}>
              <SearchSection title={SEARCH_COPY.places} items={places} testID="search-places">
                {shown => shown.map(p => (
                  <SearchRow key={`${p.region}/${p.slug}`} icon="location-outline" name={p.name} line={p.city} testID={`search-place-${p.slug}`}
                    onPress={() => { opened(); openPage(router, routes.place(p.region, p.slug, 'search')) }} />
                ))}
              </SearchSection>
              <SearchSection items={games} testID="search-games">
                {shown => groupByDay(shown).map(day => (
                  <View key={day.date}>
                    <DayHeader label={dayLabel(day.date, today)} count={perDay.get(day.date)} testID={`search-day-${day.date}`} />
                    {day.items.map(e => (e._external
                      ? <ExternalSessionCard key={e.id} session={e._external} onOpen={outside.openSession} hideDate />
                      : <EventCard key={e.id} event={e} currentUserId={userId ?? undefined} underDayHeader />))}
                  </View>
                ))}
              </SearchSection>
              <SearchSection title={SEARCH_COPY.programs} items={programs} testID="search-programs">
                {shown => shown.map(p => <ExternalProgramCard key={p.id} program={p} compact onOpen={programSheet.openProgram} />)}
              </SearchSection>
              <SearchSection title={userId ? SEARCH_COPY.players : SEARCH_COPY.hosts} items={people} testID="search-players">
                {shown => shown.map(p => (
                  <SearchRow key={p.id} icon="person-circle-outline" name={profileDisplayName(p)} line={p.upcoming ? SEARCH_COPY.hosting(p.upcoming) : `@${p.username}`} testID={`search-player-${p.id}`}
                    onPress={() => { opened(); openPage(router, routes.profileOf(p.id)) }} />
                ))}
              </SearchSection>
              <SearchSection title={SEARCH_COPY.clubs} items={results.clubs} testID="search-clubs">
                {shown => shown.map(c => (
                  <SearchRow key={c.id} icon="people-circle-outline" name={c.name} line={[c.location_name, c.members === 1 ? '1 member' : `${c.members} members`].filter(Boolean).join(' · ')} testID={`search-club-${c.id}`}
                    onPress={() => { opened(); openPage(router, routes.club(c.id)) }} />
                ))}
              </SearchSection>
            </React.Fragment>
          ) : null}
        </ScrollView>
      </ScreenContainer>
      {outside.sheet}
      {programSheet.sheet}
    </View>
  )
}
