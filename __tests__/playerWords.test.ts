import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'

// One name for what players join (#526, Dec 5 2026): a player's game is a "game" (Bryan, Dec 3:
// the event footer says Join game / Leave game, #483), cheers are Cheers, and nobody "RSVPs".
// "Host a game" used to open "New event." and end at "Publish event"; one Notifications screen
// said "New game alerts" above "Before events I'm going to". This fails when player-facing copy
// (a string with a space in it, or JSX text) says event(s), RSVP or kudos, outside the Events tab's
// own name and the places listed below. Code identifiers, keys, test ids and analytics names are
// one-word strings or skipped lines, so they don't count.
const ROOT = resolve(__dirname, '..')

/** Not player copy, or a term of its own. */
const ALLOWED = new Set<string>([
  'constants/legal.ts', // Terms and Privacy: legal wording, changed with TERMS_VERSION
  'constants/analytics.ts', // event names for usage metrics
  'utils/metrics.ts', // admin metrics labels
  'app/(app)/(tabs)/settings/ad-free.tsx', // "sponsored events": the ads term (hidden until ADS_LAUNCHED)
  'utils/eventShare.ts', // link-preview text for other apps; keeps "Event" as the untitled fallback
  'utils/reminders.ts', // the reminder push's untitled fallback, shared with the server's copy
])
const ALLOWED_DIRS = ['components/metrics/', 'app/(app)/(tabs)/settings/metrics/']

/** Files that still say it, with why. Only shrinks. */
const NOT_YET = new Set<string>([
  'constants/badges.ts', // "Attend events" / "Host events": mirrored by the server's badge_tiers() (badgeServerSync), so they change with a migration
])

const PLAYER_WORDS = /\b(events?|rsvps?|rsvped|kudos)\b/i

/** The Events tab is called Events: "the Events feed", "Go to Events", "from Events". */
function withoutTabName(text: string): string {
  return text
    .replace(/\bEvents (feed|tab)\b/g, '')
    .replace(/\b(to|from|on|in|under|open|opens) Events\b/g, '')
    .replace(/^Events\.?$/, '')
}

/** Player-facing strings on a line of code: quoted text with a space in it, and JSX text. */
export function playerStrings(line: string): string[] {
  const trimmed = line.trim()
  if (/^(\/\/|\*|\/\*|import |export \{)/.test(trimmed)) return []
  if (/testID|track\(|queryKey|ANALYTICS_EVENTS|eventBreadcrumb|Sentry\.|console\./.test(line)) return []
  const code = line.replace(/(^|[^:'"`])\/\/.*$/, '$1')
  const out: string[] = []
  for (const m of code.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)) {
    const s = m[2].replace(/\$\{[^}]*\}/g, '')
    if (/_/.test(s)) continue // column lists and keys ("event_id, events!inner(...)"), never copy
    if (/\s/.test(s.trim()) || /^(Event|RSVPs?|Kudos)$/.test(s)) out.push(m[2])
  }
  for (const m of code.matchAll(/>([^<>{}]+)</g)) if (m[1].trim()) out.push(m[1].trim())
  return out
}

export function badWords(line: string): string[] {
  return playerStrings(line).filter(s => PLAYER_WORDS.test(withoutTabName(s.replace(/\$\{[^}]*\}/g, ''))))
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

const findings = ['app', 'components', 'constants', 'hooks', 'utils']
  .flatMap(dir => sources(join(ROOT, dir)))
  .map(file => file.slice(ROOT.length + 1))
  .filter(file => !ALLOWED.has(file) && !ALLOWED_DIRS.some(d => file.startsWith(d)))
  .flatMap(file => readFileSync(join(ROOT, file), 'utf8').split('\n')
    .flatMap((line, i) => badWords(line).map(s => ({ file, line: i + 1, text: s }))))

describe('player words (#526)', () => {
  it('spots the old words in copy, not in code', () => {
    expect(badWords("toast.show({ title: 'Event updated!' })")).toEqual(['Event updated!'])
    expect(badWords('<Text>No past events attended.</Text>')).toEqual(['No past events attended.'])
    expect(badWords("label: 'RSVPs and settings'")).toEqual(['RSVPs and settings'])
    expect(badWords("body: 'Tap ⋯ on a card in the Events feed to hide it.'")).toEqual([])
    expect(badWords("goToEvents: 'Go to Events',")).toEqual([])
    expect(badWords("<ScreenHeader title=\"Events\" />")).toEqual([])
    expect(badWords("queryKey('event', id)")).toEqual([])
    expect(badWords("if (event === 'PASSWORD_RECOVERY') toForm()")).toEqual([])
    expect(badWords('// the event footer says Join game')).toEqual([])
    expect(badWords("track('event_joined', { from: 'feed' })")).toEqual([])
    expect(badWords("supabase.from('events')")).toEqual([])
    expect(badWords("label: `${event.title}, ${s.label}`")).toEqual([])
    expect(badWords("title: title ?? 'Event'")).toEqual(['Event'])
  })

  it('no player-facing "event", "RSVP" or "kudos" outside the allowed places', () => {
    const unexpected = findings.filter(f => !NOT_YET.has(f.file)).map(f => `${f.file}:${f.line} "${f.text}"`)
    expect(unexpected).toEqual([])
  })

  it('the not-yet list only shrinks', () => {
    const fixed = [...NOT_YET].filter(f => !findings.some(x => x.file === f))
    expect(fixed).toEqual([])
  })
})
