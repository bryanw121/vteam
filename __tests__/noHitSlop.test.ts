import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'

// #670: `hitSlop` does nothing on the web (react-native-web ignores it), so a control drawn
// under 44 pt stays small for every browser player. Grow the touchable instead and keep the
// look: `hitV(drawn)` / `hitSquare(drawn)` from utils/hitArea.ts (#386), or IconButton / Chip,
// which do it themselves. The counts below are what each file still had on Dec 11 2026; they
// only shrink: a new hitSlop fails, and a file with fewer fails until its count here is lowered.
const ROOT = resolve(__dirname, '..')

/** hitSlop uses per file (Dec 11 2026). */
const LEFT: Record<string, number> = {
  'app/(app)/(tabs)/settings/badges.tsx': 1,
  'app/(app)/(tabs)/settings/hidden.tsx': 1,
  'app/(app)/club/[id].tsx': 1,
  'app/(app)/scorekeeper/[id]/copy.tsx': 1,
  'app/(app)/search.tsx': 2,
  'app/(app)/welcome.tsx': 1,
  'app/(auth)/login.tsx': 1,
  'components/DiscussionComposer.tsx': 2,
  'components/EventCommentRow.tsx': 3,
  'components/Input.tsx': 1,
  'components/LocationPickerField.tsx': 3,
  'components/MyEventsRail.tsx': 1,
  'components/NotificationPopup.tsx': 2,
  'components/SignInButton.tsx': 1,
  'components/chat/ChatComposer.tsx': 1,
  'components/club/ClubHero.tsx': 4,
  'components/club/ClubListParts.tsx': 1,
  'components/club/ClubUpdates.tsx': 2,
  'components/club/PollComposerSheet.tsx': 1,
  'components/event/EventSummary.tsx': 3,
  'components/event/JoinFooter.tsx': 1,
  'components/event/people/RosterCard.tsx': 1,
  'components/event/people/WaitlistList.tsx': 1,
  'components/events/CalendarPagers.tsx': 2,
  'components/events/FeedCity.tsx': 1,
  'components/events/FeedFilterSheet.tsx': 1,
  'components/events/FeedHiding.tsx': 3,
  'components/profile/EditProfileForm.tsx': 2,
  'components/tour/TourOverlay.tsx': 1,
  'components/tournament/BracketView.tsx': 1,
  'components/tournament/CommentRow.tsx': 3,
  'components/tournament/InviteModal.tsx': 1,
  'components/tournament/OverviewTab.tsx': 4,
  'components/tournament/ScheduleTab.tsx': 2,
  'components/tournament/TeamCard.tsx': 1,
  'components/tournament/TournamentSummary.tsx': 1,
  'components/ui/IconButton.tsx': 1,
}

const HIT_SLOP = /\bhitSlop\s*[=:]/g

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.tsx?$/.test(name) ? [relative(ROOT, path).split('\\').join('/')] : []
  })
}

export function countHitSlop(src: string): number {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
  return (code.match(HIT_SLOP) ?? []).length
}

const counts = new Map(
  ['app', 'components'].flatMap(d => files(join(ROOT, d))).map(f => [f, countHitSlop(readFileSync(join(ROOT, f), 'utf8'))] as const).filter(([, n]) => n > 0),
)

describe('no new hitSlop (#670): it does nothing on the web', () => {
  it('counts real uses, not comments', () => {
    expect(countHitSlop('<Pressable hitSlop={8} />')).toBe(1)
    expect(countHitSlop('const s = { hitSlop: 8 }')).toBe(1)
    expect(countHitSlop('// hitSlop={8} does nothing on web')).toBe(0)
    expect(countHitSlop('/* hitSlop={8} */')).toBe(0)
  })

  it('no file has more than it had', () => {
    const over = [...counts].filter(([f, n]) => n > (LEFT[f] ?? 0)).map(([f, n]) => `${f}: ${n} (allowed ${LEFT[f] ?? 0})`)
    expect(over).toEqual([])
  })

  it('the counts only shrink: lower a count when a file drops a hitSlop', () => {
    const under = Object.entries(LEFT).filter(([f, n]) => (counts.get(f) ?? 0) < n).map(([f, n]) => `${f}: ${counts.get(f) ?? 0} (listed ${n})`)
    expect(under).toEqual([])
  })
})
