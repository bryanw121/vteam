import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'

// #605: text that can't grow gets cut off at bigger text sizes. A title, venue, price or button
// label wraps instead of ending in "…" (numberOfLines), and a style that sets a font size
// doesn't also fix the height (use minHeight), or the words spill out of the box.
// The counts below are what each file had when this test was added (Dec 7 2026). They only
// shrink: a new numberOfLines or a new fixed height fails, and a file with fewer than its count
// fails until the count here is lowered. Previews that offer "More" (chat previews, notes) keep
// their clamp: lower the count only when a clamp is really gone.
const ROOT = resolve(__dirname, '..')

/** numberOfLines per file (Dec 7 2026). */
const CLAMPS: Record<string, number> = {
  'app/(app)/(tabs)/settings/badges.tsx': 1,
  'app/(app)/(tabs)/settings/feedback.tsx': 1,
  'app/(app)/(tabs)/settings/hidden.tsx': 2,
  'app/(app)/(tabs)/settings/metrics/[id].tsx': 1,
  'app/(app)/(tabs)/settings/payments.tsx': 1,
  'app/(app)/(tabs)/settings/silenced.tsx': 2,
  'app/(app)/club/create.tsx': 1,
  'app/(app)/scorekeeper/[id]/index.tsx': 6,
  'app/(app)/scorekeeper/index.tsx': 1,
  'app/(app)/scorekeeper/new.tsx': 1,
  'app/(app)/scores/[id]/index.tsx': 3,
  'app/(app)/scores/[id]/keep.tsx': 2,
  'app/(app)/search.tsx': 4,
  'app/(app)/tournament/make-teams/[id].tsx': 1,
  'app/(app)/tournaments.tsx': 3,
  'components/BadgeIcon.tsx': 1,
  'components/ClubLocationCard.tsx': 2,
  'components/ClubLocationField.tsx': 1,
  'components/ClubPostCard.tsx': 2,
  'components/DiscussionComposer.tsx': 2,
  'components/EventCard.tsx': 2,
  'components/EventCommentRow.tsx': 1,
  'components/ExternalProgramCard.tsx': 1,
  'components/ExternalSessionCard.tsx': 3,
  'components/FriendsGoingLine.tsx': 1,
  'components/Input.tsx': 4,
  'components/LinkedText.tsx': 4,
  'components/LocationPickerField.tsx': 2,
  'components/MessageBubble.tsx': 2,
  'components/MyEventsRail.tsx': 4,
  'components/NotificationPopup.tsx': 2,
  'components/ads/FeedBanner.tsx': 2,
  'components/auth/JoinContextCard.tsx': 1,
  'components/book/CourtGrid.tsx': 1,
  'components/book/FacilityCard.tsx': 1,
  'components/chat/ChatComposer.tsx': 1,
  'components/chat/ChatListParts.tsx': 4,
  'components/chat/ChatRoomHeader.tsx': 1,
  'components/club/ClubEditForm.tsx': 1,
  'components/club/ClubListParts.tsx': 4,
  'components/club/ClubMembersList.tsx': 1,
  'components/club/ClubStyleEditor.tsx': 1,
  'components/club/ClubSummary.tsx': 1,
  'components/club/PollBlock.tsx': 1,
  'components/event/CheersTab.tsx': 1,
  'components/event/CohostsDialog.tsx': 2,
  'components/event/DragGhost.tsx': 1,
  'components/event/EventHero.tsx': 2,
  'components/event/EventSummary.tsx': 7,
  'components/event/EventTabBar.tsx': 1,
  'components/event/JoinIntentSheet.tsx': 1,
  'components/event/PayToJoinPanel.tsx': 1,
  'components/event/PlayerPicker.tsx': 2,
  'components/event/TeamPassCard.tsx': 1,
  'components/event/people/CourtQueueCard.tsx': 1,
  'components/event/people/RequestList.tsx': 1,
  'components/event/people/RosterCard.tsx': 4,
  'components/event/people/WaitlistList.tsx': 1,
  'components/events/CalendarPagers.tsx': 5,
  'components/events/EventsHeader.tsx': 1,
  'components/events/FeedCity.tsx': 2,
  'components/events/FeedDay.tsx': 1,
  'components/events/FeedFilterSheet.tsx': 1,
  'components/events/FeedHiding.tsx': 1,
  'components/events/NextUpCard.tsx': 2,
  'components/host/BringItemsSection.tsx': 1,
  'components/host/DetailsSection.tsx': 3,
  'components/host/MoreOptionsSection.tsx': 1,
  'components/host/PayProductSheet.tsx': 1,
  'components/metrics/MetricBits.tsx': 2,
  'components/metrics/MetricsTabs.tsx': 1,
  'components/nav/LeftRail.tsx': 1,
  'components/nav/TabBar.tsx': 1,
  'components/nav/TopBar.tsx': 1,
  'components/notifications/NotificationRow.tsx': 2,
  'components/profile/BorderSwatch.tsx': 1,
  'components/profile/DeletionPlanList.tsx': 1,
  'components/profile/EditProfileForm.tsx': 2,
  'components/profile/FriendRow.tsx': 2,
  'components/profile/ProfileHero.tsx': 4,
  'components/profile/TrophyCase.tsx': 2,
  'components/programs/FreeAgentRow.tsx': 1,
  'components/programs/FreeAgentSheet.tsx': 2,
  'components/programs/FreeAgentStrip.tsx': 1,
  'components/programs/SheetScoringPanel.tsx': 1,
  'components/programs/SheetTeamsView.tsx': 3,
  'components/scoresheet/CourtSpot.tsx': 1,
  'components/scoresheet/FixSheet.tsx': 1,
  'components/scoresheet/LineupSetup.tsx': 1,
  'components/scoresheet/MatchRow.tsx': 2,
  'components/scoresheet/PlayerChip.tsx': 1,
  'components/scoresheet/RosterTextSheet.tsx': 1,
  'components/scoresheet/SimpleScorePanel.tsx': 2,
  'components/scoresheet/SimpleScoreboard.tsx': 2,
  'components/scoresheet/TeamNumbersCard.tsx': 1,
  'components/scoresheet/TextSheet.tsx': 1,
  'components/scoresheet/TimelineSheet.tsx': 1,
  'components/scoresheet/TimeoutTimer.tsx': 1,
  'components/tournament/BracketView.tsx': 4,
  'components/tournament/MatchResultSheet.tsx': 3,
  'components/tournament/SeedSheet.tsx': 1,
  'components/tournament/StandingsTable.tsx': 1,
  'components/tournament/TournamentSheets.tsx': 1,
  'components/ui/ScreenHeader.tsx': 2,
  'components/ui/Text.tsx': 1,
}

/** Style objects with both a fixed height and a fontSize, per file (Dec 7 2026). */
const FIXED_HEIGHT_TEXT: Record<string, number> = {
  'app/(app)/(tabs)/(main)/chat.tsx': 1,
  'components/BadgeIcon.tsx': 1,
  'constants/styles.ts': 1,
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

export function clampCount(src: string): number {
  return (src.match(/numberOfLines/g) ?? []).length
}

/** Style objects (one level of braces) that set both height and fontSize; minHeight and lineHeight don't count. */
export function fixedHeightTextCount(src: string): number {
  return [...src.matchAll(/\{[^{}]*\}/g)].filter(m => /(^|[\s,{])height\s*:/.test(m[0]) && /\bfontSize\s*:/.test(m[0])).length
}

const files = [...sources(join(ROOT, 'app')), ...sources(join(ROOT, 'components')), join(ROOT, 'constants/styles.ts')]
const counts = files.map(file => {
  const src = readFileSync(file, 'utf8')
  return { file: file.slice(ROOT.length + 1), clamps: clampCount(src), fixed: fixedHeightTextCount(src) }
})

describe('text can grow (#605)', () => {
  it('spots clamps and fixed heights on text', () => {
    expect(clampCount('<Text numberOfLines={1}>')).toBe(1)
    expect(fixedHeightTextCount('{ height: 40, fontSize: 16 }')).toBe(1)
    expect(fixedHeightTextCount('{ minHeight: 40, lineHeight: 20, fontSize: 16 }')).toBe(0)
    expect(fixedHeightTextCount('{ height: 40, width: 40 }')).toBe(0)
  })

  it('no new numberOfLines: let the text wrap', () => {
    expect(counts.filter(c => c.clamps > (CLAMPS[c.file] ?? 0)).map(c => `${c.file}: ${c.clamps} (allowed ${CLAMPS[c.file] ?? 0})`)).toEqual([])
  })

  it('no new style fixes the height of text: use minHeight', () => {
    expect(counts.filter(c => c.fixed > (FIXED_HEIGHT_TEXT[c.file] ?? 0)).map(c => `${c.file}: ${c.fixed} (allowed ${FIXED_HEIGHT_TEXT[c.file] ?? 0})`)).toEqual([])
  })

  it('the lists only shrink: lower a count once a clamp or fixed height is gone', () => {
    const now = new Map(counts.map(c => [c.file, c]))
    expect(Object.entries(CLAMPS).filter(([f, n]) => (now.get(f)?.clamps ?? 0) < n).map(([f]) => f)).toEqual([])
    expect(Object.entries(FIXED_HEIGHT_TEXT).filter(([f, n]) => (now.get(f)?.fixed ?? 0) < n).map(([f]) => f)).toEqual([])
  })
})
