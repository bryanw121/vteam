import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { dirname, join, relative, resolve } from 'path'

/**
 * UI and business logic stay in their own layers (refactor plan, Dec 11 2026):
 *
 *   app/ (screens)        wire it up: hooks in, data and callbacks out to components, navigate
 *   hooks/<area>/use*.ts  view-model: lib/query over the api and the rules; toasts
 *   hooks/<area>/api.ts   every Supabase call (the only importer of lib/supabase)
 *   hooks/<area>/rules.ts pure business rules: no React, no Supabase
 *   components/           presentational: props in, callbacks out
 *
 * So restyling a component can't reach a query or a rule, and a rule change is one file.
 * The lists below are the files that broke a rule when this guard was added (Dec 11 2026,
 * refactor 1/12). They only shrink: a new file that breaks a rule fails, and a file that no
 * longer breaks it fails until it is taken off its list. Details: docs/agents/layout.md.
 */
const ROOT = resolve(__dirname, '..')
const SCANNED = ['app', 'components', 'hooks', 'lib', 'contexts', 'utils', 'constants']

/** May import lib/supabase without being on a list: the client, realtime, the auth listener, the api modules. */
const SUPABASE_HOMES = new Set(['lib/supabase.ts', 'lib/realtime.ts', 'contexts/session.tsx'])
const isApiModule = (f: string) => /^hooks\/(.+\/)?api\.ts$/.test(f)
const isRulesModule = (f: string) => /^hooks\/(.+\/)?rules\.ts$/.test(f)

/** Data modules a component may not import: they read, write, listen or toast. */
const DATA_LIBS = ['lib/supabase', 'lib/query', 'lib/realtime', 'lib/toast']

/** Components that import one of them by design, for good (not a shrink-only list). */
const COMPONENT_EXCEPTIONS: Record<string, string> = {
  'components/ToastHost.tsx': 'draws the toasts lib/toast queues; it is the one listener',
}

// ── Today's offenders (shrink-only) ──────────────────────────────────────────

/** Files outside an api module that import lib/supabase (rule 1). */
const SUPABASE_IMPORTERS: string[] = [
  'app/(app)/(tabs)/(main)/chat.tsx',
  'app/(app)/(tabs)/(main)/clubs.tsx',
  'app/(app)/(tabs)/settings/feedback.tsx',
  'app/(app)/(tabs)/settings/payments.tsx',
  'app/(app)/club/create.tsx',
  'app/(app)/host.tsx',
  'app/(auth)/login.tsx',
  'app/(auth)/register.tsx',
  'app/(auth)/reset-password.tsx',
  'app/_layout.tsx',
  'components/LocationPickerField.tsx',
  'hooks/chat/useChatGame.ts',
  'hooks/chat/useClubMentionables.ts',
  'hooks/chat/useSendGame.ts',
  'hooks/club/clubPostWrites.ts',
  'hooks/club/useClubEdit.ts',
  'hooks/club/useClubMedia.ts',
  'hooks/club/useClubMembership.ts',
  'hooks/club/useClubStyle.ts',
  'hooks/club/useDeleteClub.ts',
  'hooks/event/paymentLink.ts',
  'hooks/event/useCohosts.ts',
  'hooks/event/useCourtQueue.ts',
  'hooks/event/useDeleteEvent.ts',
  'hooks/event/useEventAttendance.ts',
  'hooks/event/useEventBringList.ts',
  'hooks/event/useEventCheers.ts',
  'hooks/event/useEventComments.ts',
  'hooks/event/useEventData.ts',
  'hooks/event/useEventPayments.ts',
  'hooks/event/useEventTeams.ts',
  'hooks/event/useMyDenialReason.ts',
  'hooks/event/useMyTeamSpot.ts',
  'hooks/event/usePayToJoin.ts',
  'hooks/feed/fallback.ts',
  'hooks/feed/fetch.ts',
  'hooks/host/useHostBringList.ts',
  'hooks/host/useHostContext.ts',
  'hooks/host/useHostForm.ts',
  'hooks/host/useSaveEvent.ts',
  'hooks/host/useStoreProducts.ts',
  'hooks/notifications/inbox.ts',
  'hooks/paymentStoreList.ts',
  'hooks/tournament/useMakeTeams.ts',
  'hooks/tournament/useSaveTournament.ts',
  'hooks/tournament/useTournamentDraft.ts',
  'hooks/useAccountDeletion.ts',
  'hooks/useAdFree.ts',
  'hooks/useAdminMetrics.ts',
  'hooks/useAlsoOn.ts',
  'hooks/useBadgeArt.ts',
  'hooks/useBadges.ts',
  'hooks/useChatImageUrl.ts',
  'hooks/useCheersSummary.ts',
  'hooks/useClub.ts',
  'hooks/useClubPollActions.ts',
  'hooks/useConversations.ts',
  'hooks/useEventHistory.ts',
  'hooks/useExternalPrograms.ts',
  'hooks/useForecast.ts',
  'hooks/useFreeAgents.ts',
  'hooks/useFriends.ts',
  'hooks/useFriendsGoing.ts',
  'hooks/useHiddenFeed.ts',
  'hooks/useHostNextGame.ts',
  'hooks/useMajorCities.ts',
  'hooks/useMessages.ts',
  'hooks/useMyClubsBrief.ts',
  'hooks/useMyCredits.ts',
  'hooks/useMyGameRecap.ts',
  'hooks/useMyProfile.ts',
  'hooks/useMyUpcomingEvents.ts',
  'hooks/useNotifications.ts',
  'hooks/useOpenDm.ts',
  'hooks/useOutsideSession.ts',
  'hooks/usePaymentStores.ts',
  'hooks/usePlayedWith.ts',
  'hooks/usePoints.ts',
  'hooks/useRefundMetrics.ts',
  'hooks/useRefunds.ts',
  'hooks/useReportUser.ts',
  'hooks/useSavedFeedFilters.ts',
  'hooks/useSearch.ts',
  'hooks/useSignOut.ts',
  'hooks/useSilencedUsers.ts',
  'hooks/useTags.ts',
  'hooks/useTournamentList.ts',
  'hooks/useUpcomingHosted.ts',
  'hooks/useUserProfile.ts',
  'hooks/useUserSettings.ts',
  'lib/analytics.ts',
  'lib/attendance.ts',
  'lib/feedPrefetch.web.ts',
  'lib/feedback.ts',
  'lib/memberSearch.ts',
  'lib/passwordReset.ts',
  'lib/searchTerms.ts',
  'lib/sessionUser.ts',
  'lib/socialAuth.ts',
  'lib/startupConfig.ts',
  'lib/storedFile.ts',
  'lib/usernameAuth.ts',
  'utils/eventCardPreviews.ts',
  'utils/pushNotifications.ts',
  'utils/pushNotifications.web.ts',
]

/** Components that import lib/supabase, lib/query, lib/realtime, lib/toast, expo-router or a data hook (rule 2). */
const COMPONENTS_WITH_DATA: string[] = [
  'components/AppBadgeSync.tsx',
  'components/BadgeIcon.tsx',
  'components/ClubPostCard.tsx',
  'components/CreateMenuList.tsx',
  'components/ErrorFallback.tsx',
  'components/EventCard.tsx',
  'components/EventCommentRow.tsx',
  'components/LocationPickerField.tsx',
  'components/MajorCityAutocomplete.tsx',
  'components/MessageBubble.tsx',
  'components/MyEventsRail.tsx',
  'components/PushAskSheet.tsx',
  'components/ReportSheet.tsx',
  'components/WebStackContentTransition.tsx',
  'components/auth/AuthScreen.tsx',
  'components/chat/ChatGameCard.tsx',
  'components/club/ClubListParts.tsx',
  'components/club/PollBlock.tsx',
  'components/club/PollComposerSheet.tsx',
  'components/event/CohostsDialog.tsx',
  'components/event/DetailsTab.tsx',
  'components/event/EventDetailRoute.web.tsx',
  'components/event/EventDetailScreen.tsx',
  'components/event/EventSummary.tsx',
  'components/event/ForecastRow.tsx',
  'components/event/JoinFooter.tsx',
  'components/event/PayToJoinPanel.tsx',
  'components/event/PlayerPicker.tsx',
  'components/event/WebPushNudge.tsx',
  'components/event/people/CourtQueueCard.tsx',
  'components/event/people/RequestList.tsx',
  'components/event/people/RosterCard.tsx',
  'components/events/EventsFeedDesktop.tsx',
  'components/events/EventsFeedMobile.tsx',
  'components/events/FeedCity.tsx',
  'components/host/DetailsSection.tsx',
  'components/host/PayProductSheet.tsx',
  'components/metrics/LivePanel.tsx',
  'components/metrics/OverviewPanel.tsx',
  'components/metrics/PeoplePanel.tsx',
  'components/metrics/RefundsPanel.tsx',
  'components/metrics/ReportsPanel.tsx',
  'components/metrics/RetentionPanel.tsx',
  'components/metrics/SearchPanel.tsx',
  'components/nav/LeftRail.tsx',
  'components/nav/TopBar.tsx',
  'components/profile/EditProfileForm.tsx',
  'components/profile/FriendButton.tsx',
  'components/profile/GameAlertsCard.tsx',
  'components/profile/PlayedWithCard.tsx',
  'components/profile/ProfileMenu.tsx',
  'components/profile/useAvatarUploader.ts',
  'components/programs/FreeAgentRow.tsx',
  'components/programs/FreeAgentStrip.tsx',
  'components/programs/LiveScoresLink.tsx',
  'components/programs/SheetScoringPanel.tsx',
  'components/scoresheet/MatchClock.tsx',
  'components/settings/WebPushCard.tsx',
  'components/share/SendGameSheet.tsx',
  'components/tournament/CommentRow.tsx',
  'components/tournament/InviteModal.tsx',
  'components/tournament/create/TournamentWizard.tsx',
  'components/ui/OneTimeBanner.tsx',
]

// ── Scanner ──────────────────────────────────────────────────────────────────

const EXTENSIONS = ['.ts', '.tsx', '.web.ts', '.web.tsx', '.native.ts', '.native.tsx', '.ios.tsx', '.android.tsx']

function files(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.tsx?$/.test(name) && !/\.d\.ts$/.test(name) ? [relative(ROOT, path).split('\\').join('/')] : []
  })
}

/** Every module specifier a file imports, re-exports, lazily imports or requires (comments ignored). */
export function specifiers(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
  const out: string[] = []
  const patterns = [
    /\b(?:import|export)\s[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
  ]
  for (const re of patterns) for (const m of code.matchAll(re)) out.push(m[1])
  return out
}

/** The repo path (no extension) a specifier points at, or the bare package name. */
export function target(from: string, spec: string): string {
  if (!spec.startsWith('.')) return spec
  const path = join(dirname(from), spec).split('\\').join('/')
  return path.replace(/\.(web|native|ios|android)?\.?tsx?$/, '').replace(/\.$/, '')
}

/** A target with its extension, when it is a file in the repo (index files included). */
function resolveFile(base: string): string | undefined {
  for (const ext of EXTENSIONS) if (existsSync(join(ROOT, base + ext))) return base + ext
  for (const ext of EXTENSIONS) if (existsSync(join(ROOT, base, 'index' + ext))) return `${base}/index${ext}`
  return undefined
}

const all = SCANNED.flatMap(d => files(join(ROOT, d)))
const imports = new Map<string, string[]>(all.map(f => [f, specifiers(readFileSync(join(ROOT, f), 'utf8')).map(s => target(f, s))]))
const importsLib = (f: string, lib: string) => (imports.get(f) ?? []).some(t => t === lib || t === `${lib}/index`)

/** hooks/ files that read, write, listen or toast, directly or through another hooks/ file. */
const dataHooks = (() => {
  const hooks = all.filter(f => f.startsWith('hooks/'))
  const data = new Set(hooks.filter(f => DATA_LIBS.some(l => importsLib(f, l))))
  let grew = true
  while (grew) {
    grew = false
    for (const f of hooks) {
      if (data.has(f)) continue
      const uses = (imports.get(f) ?? []).map(resolveFile).filter((x): x is string => !!x)
      if (uses.some(u => data.has(u))) { data.add(f); grew = true }
    }
  }
  return data
})()

const supabaseImporters = all.filter(f => importsLib(f, 'lib/supabase') && !SUPABASE_HOMES.has(f) && !isApiModule(f)).sort()

export function componentDataImports(f: string): string[] {
  return (imports.get(f) ?? []).filter(t =>
    DATA_LIBS.some(l => t === l || t === `${l}/index`) ||
    t === 'expo-router' ||
    (t.startsWith('hooks/') && dataHooks.has(resolveFile(t) ?? '')),
  )
}
const componentsWithData = all
  .filter(f => f.startsWith('components/') && !(f in COMPONENT_EXCEPTIONS) && componentDataImports(f).length > 0)
  .sort()

const rulesBreaking = all.filter(isRulesModule).filter(f =>
  (imports.get(f) ?? []).some(t => t === 'react' || t === 'react-native' || t.startsWith('react-native/') || t === 'lib/supabase'),
)

describe('layers: UI and business logic stay apart (refactor plan)', () => {
  it('reads every kind of import', () => {
    const src = [
      "import { supabase } from '../lib/supabase'",
      "import type { X } from './x'",
      "export { y } from '../y'",
      "import '../polyfill'",
      "const m = await import('../lazy')",
      "const r = require('../req')",
      "// import { no } from '../commented'",
      "/* import { no } from '../blocked' */",
    ].join('\n')
    expect(specifiers(src)).toEqual(['../lib/supabase', './x', '../y', '../polyfill', '../lazy', '../req'])
    expect(target('components/event/Card.tsx', '../../lib/supabase')).toBe('lib/supabase')
    expect(target('app/(app)/host.tsx', 'expo-router')).toBe('expo-router')
  })

  it('finds what it guards (the scanner sees real files)', () => {
    expect(all.length).toBeGreaterThan(300)
    expect(importsLib('hooks/tournament/api.ts', 'lib/supabase')).toBe(true)
    expect(dataHooks.has('hooks/tournament/useTournamentData.ts')).toBe(true)
  })

  it('only api modules import lib/supabase (no new file does)', () => {
    expect(supabaseImporters.filter(f => !SUPABASE_IMPORTERS.includes(f))).toEqual([])
  })

  it('components only render (no new one reads, writes, toasts or navigates)', () => {
    expect(componentsWithData.filter(f => !COMPONENTS_WITH_DATA.includes(f)).map(f => `${f}: ${componentDataImports(f).join(', ')}`)).toEqual([])
  })

  it('rules are plain functions (no React, react-native or Supabase)', () => {
    expect(rulesBreaking).toEqual([])
  })

  it('the lists only shrink: a fixed file comes off its list', () => {
    expect(SUPABASE_IMPORTERS.filter(f => !supabaseImporters.includes(f))).toEqual([])
    expect(COMPONENTS_WITH_DATA.filter(f => !componentsWithData.includes(f))).toEqual([])
  })

  it('the lists stay sorted and without repeats', () => {
    for (const list of [SUPABASE_IMPORTERS, COMPONENTS_WITH_DATA]) {
      expect(list).toEqual([...new Set(list)].sort())
    }
  })
})
