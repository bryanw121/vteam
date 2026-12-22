/**
 * The Events tab on phones and narrow web (#217 part 4): header, week strip,
 * chips, then the feed by day. Three scrollers: the document itself on narrow
 * web (doc-scroll mode), a ScrollView for an empty feed, a SectionList
 * otherwise. Moved as is from the screen.
 */
import React, { memo, useRef } from 'react'
import { Platform, ScrollView, SectionList, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native'
import { Text } from '../ui/Text'
import { Spinner } from '../ui/Spinner'
import { DocPullToRefresh } from '../RefreshControl'
import { DayHeader } from '../ui/DayHeader'
import { EventCard } from '../EventCard'
import { ExternalSessionCard } from '../ExternalSessionCard'
import { ExternalProgramCard } from '../ExternalProgramCard'
import { FeedBanner } from '../ads/FeedBanner'
import { SponsoredLabel } from '../ads/SponsoredLabel'
import { TourTarget } from '../tour/TourTarget'
import { EventsHeader } from './EventsHeader'
import { FeedItemShell, HiddenCountRow } from './FeedHiding'
import { UpcomingDaysStrip, weekNavStyles } from './CalendarPagers'
import { myStatusFor } from '../../hooks/feed/rules'
import { useDrawRest } from '../../hooks/feed/useDrawRest'
import { firstCardCount, firstCards } from '../../utils/firstCards'
import { TOUR_TARGETS, shared, theme } from '../../constants'
import { dayLabel } from '../../utils'
import { CollapsingFeed } from './CollapsingFeed'
import { WEEK_CENTER } from '../../utils/calendarWeeks'
import type { EventWithDetails, EventsFeedMobileProps, FeedCardContext, FeedDaySection } from '../../types'

const PAD = { paddingHorizontal: theme.spacing.lg }

/** `menu`: the ⋯ hide button, for feed items that aren't the player's own (and not promoted slots). */
function MobileCard({ item, cards, menu = true, underDayHeader = true }: { item: EventWithDetails; cards: FeedCardContext; menu?: boolean; underDayHeader?: boolean }) {
  const { currentUserId } = cards
  const withMenu = menu && !(currentUserId && myStatusFor(item, currentUserId) !== null)
  const card = item._external ? (
    <ExternalSessionCard session={item._external} distance={cards.distances?.get(item.id)} onOpen={cards.onOpenSession} />
  ) : item._program ? (
    <ExternalProgramCard program={item._program} menuInset={withMenu} onOpen={cards.onOpenProgram} />
  ) : (
    <EventCard
      event={item}
      distance={cards.distances?.get(item.id)}
      currentUserId={currentUserId}
      onRsvp={item._isTournament ? undefined : cards.onRsvp}
      rsvpPending={cards.isRsvpPending(item.id)}
      friendsGoing={cards.friendsGoing.get(item.id)}
      forecast={cards.forecasts.get(item.id)}
      menuInset={withMenu}
      hosted
      underDayHeader={underDayHeader}
    />
  )
  return (
    <View style={PAD}>
      {cards.sponsoredIds.has(item.id) && <SponsoredLabel />}
      {withMenu ? (
        <FeedItemShell
          onMore={() => cards.onMore(item)}
          moreLabel={`Hide options for ${item.title}`}
          hidden={cards.hiddenItemIds.has(item.id)}
          onUnhide={() => cards.onUnhide(item)}
        >
          {card}
        </FeedItemShell>
      ) : card}
    </View>
  )
}

/** The card, then any ads planned after it (planFeedAds). */
function FeedEvent({ item, cards }: { item: EventWithDetails; cards: FeedCardContext }) {
  const ads = cards.adPlan.get(item.id)
  if (!ads) return <MobileCard item={item} cards={cards} />
  return (
    <>
      <MobileCard item={item} cards={cards} />
      {ads.map(ad => ad.kind === 'banner' ? (
        <View key={`ad-${ad.banner.id}`} style={PAD}>
          <FeedBanner banner={ad.banner} />
        </View>
      ) : (
        <MobileCard key={`sponsored-${ad.event.id}`} item={ad.event} cards={cards} menu={false} underDayHeader={false} />
      ))}
    </>
  )
}

export const EventsFeedMobile = memo(function EventsFeedMobile(p: EventsFeedMobileProps) {
  const { sections, cards, refreshControl } = p
  const lastScrollY = useRef(0)
  // Phones (the app): the header collapses with the feed, Instagram and Apple style (Dec 5 2026).
  // Narrow web scrolls the whole page instead (doc-scroll), so the header leaves with it there.
  const collapsing = Platform.OS !== 'web' && !p.docScrollActive && sections.length > 0
  const emptyOrLoading = sections.length === 0 ? p.feedEmpty : null
  // Narrow web: the cards that fill the window first, the rest once those are painted.
  const { height } = useWindowDimensions()
  const drawAll = useDrawRest({
    ready: p.docScrollActive && sections.length > 0,
    now: p.selectedDate !== p.today,
    memoryKey: 'tab:events',
  })
  const drawnDays = firstCards(sections, drawAll ? Infinity : firstCardCount(height))
  const footerSpinner = p.loading && sections.length > 0
    ? <Spinner style={{ marginVertical: theme.spacing.lg }} color={theme.colors.primaryText} />
    : null

  const renderSectionHeader = (section: FeedDaySection) => (
    <DayHeader
      style={styles.sectionHeader}
      label={dayLabel(section.date, p.today)}
      count={section.data.length}
      testID={`feed-day-${section.date}`}
    />
  )

  const renderSectionFooter = (section: FeedDaySection) => (
    section.hiddenCount > 0 ? (
      <View style={PAD}>
        <HiddenCountRow count={section.hiddenCount} revealed={section.revealed} onToggle={() => p.onToggleReveal(section.date)} />
      </View>
    ) : null
  )

  // The rail pads itself (`inset`) so its cards scroll to the screen's edge.
  const railRow = <>{p.rail}</>

  const headerBlock = (
    <View
      onTouchStart={p.onHeaderTouchStart}
      onTouchEnd={p.onHeaderTouchEnd}
      onTouchCancel={p.onHeaderTouchEnd}
    >
      <EventsHeader wide={false} right={p.headerRight} onSearch={p.onSearch} />

      {p.filterChips}

      {/* Compact two-week days strip (hidden under Tournament filter unless tour targets it) */}
      {p.showCalendar && (
        <TourTarget id={TOUR_TARGETS.calendar}>
          <UpcomingDaysStrip
            today={p.today}
            lastDay={p.windowEnd}
            selectedDate={p.selectedDate}
            markedDates={p.markedDates}
            onSelectDate={p.onSelectDate}
          />
        </TourTarget>
      )}
    </View>
  )

  let feed: React.ReactNode
  if (p.docScrollActive) {
    // Doc-scroll mode: plain View in document flow — the BODY scrolls (the
    // screen's window scroll listener handles load-more; the tabs shell the tab
    // bar). Keep the full tree mounted so Safari/Chrome can collapse URL bars.
    feed = (
      <View ref={p.feedContentRef} onLayout={p.feedDocLayout} style={{ paddingBottom: p.tabBarHeight + 32 }}>
        <DocPullToRefresh {...refreshControl.props} />
        {railRow}
        <View testID="events-feed">
        {emptyOrLoading ?? drawnDays.map(({ section, shown }) => (
          <View key={section.date} ref={section.date === p.selectedDate ? p.pickedDayRef : undefined}>
            {renderSectionHeader(section)}
            {shown.map(item => <FeedEvent key={item.id} item={item} cards={cards} />)}
            {shown.length === section.data.length ? renderSectionFooter(section) : null}
          </View>
        ))}
        {drawAll ? footerSpinner : null}
        {drawAll && p.feedEnd ? <View style={PAD}>{p.feedEnd}</View> : null}
        </View>
      </View>
    )
  } else if (emptyOrLoading) {
    feed = (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: p.tabBarHeight + 32 }}
        refreshControl={refreshControl}
      >
        {/* The rail is derived from all loaded events, so it can be
            non-empty even when the active filter matches nothing. */}
        {railRow}
        {emptyOrLoading}
      </ScrollView>
    )
  } else if (collapsing) {
    // The header rides over the list and slides away with the scroll (CollapsingFeed, native only).
    feed = (
      <CollapsingFeed
        header={headerBlock}
        feedHeaderRef={p.feedHeaderRef}
        sectionListRef={p.sectionListRef}
        refreshControl={refreshControl}
        bottomInset={p.tabBarHeight + 32}
        listProps={{
          sections,
          keyExtractor: item => item.id,
          ListHeaderComponent: railRow,
          renderItem: ({ item }) => <FeedEvent item={item} cards={cards} />,
          extraData: cards,
          renderSectionHeader: ({ section }) => renderSectionHeader(section),
          renderSectionFooter: ({ section }) => renderSectionFooter(section),
          stickySectionHeadersEnabled: false,
          initialNumToRender: 6,
          maxToRenderPerBatch: 8,
          windowSize: 7,
          removeClippedSubviews: Platform.OS === 'android',
          onEndReached: () => { p.onNearBottom() },
          onEndReachedThreshold: 0.5,
          ListFooterComponent: footerSpinner ?? (p.feedEnd ? <View style={PAD}>{p.feedEnd}</View> : undefined),
          testID: 'events-feed-list',
        }}
      />
    )
  } else {
    feed = (
      <SectionList
        ref={p.sectionListRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: p.tabBarHeight + 32 }}
        sections={sections}
        keyExtractor={item => item.id}
        // No `events-feed` testID here on purpose: the rail lives in
        // ListHeaderComponent, so tagging the list would include it and
        // defeat the scoping. The two paths e2e actually drives (desktop and
        // doc-scroll) keep the rail outside their tagged wrapper.
        ListHeaderComponent={railRow}
        renderItem={({ item }) => <FeedEvent item={item} cards={cards} />}
        extraData={cards}
        renderSectionHeader={({ section }) => renderSectionHeader(section)}
        renderSectionFooter={({ section }) => renderSectionFooter(section)}
        stickySectionHeadersEnabled={false}
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        onEndReached={() => { p.onNearBottom() }}
        onEndReachedThreshold={0.5}
        scrollEventThrottle={64}
        onScroll={({ nativeEvent: { contentOffset } }) => {
          if (Platform.OS === 'web') {
            const y = contentOffset.y
            const diff = y - lastScrollY.current
            lastScrollY.current = y
            if (y <= 60) { p.onScrollTabBar(false); return }
            if (Math.abs(diff) > 5) p.onScrollTabBar(diff > 0)
          }
        }}
        ListFooterComponent={footerSpinner ?? (p.feedEnd ? <View style={PAD}>{p.feedEnd}</View> : undefined)}
        refreshControl={refreshControl}
      />
    )
  }

  return (
    // Doc-scroll mode: auto height so the feed extends the document (body scrolls)
    <View ref={p.screenRootRef} style={p.docScrollActive ? [shared.screen, { flex: undefined }] : shared.screen}>
      {collapsing ? null : headerBlock}

      {feed}

      {p.overlays}
    </View>
  )
})

const styles = StyleSheet.create({
  // The day title itself is the shared DayHeader (#659); the feed only adds its side gutter.
  sectionHeader: { paddingHorizontal: theme.spacing.lg },
})
