import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'

// Tenet: scalable by design (CLAUDE.md, Dec 4 2026). Adding a city is configuration
// (constants/feedRegions.ts and Skelly's feeds), so app code never names a city.
// This fails when a file not listed below says "Austin" or 'austin' in code, and when a
// listed file no longer does (so the list only shrinks: delete its line once a file
// reads the viewer's city from useFeedCity / useFeedRegion instead).
const ROOT = resolve(__dirname, '..')

/** Where city names belong: the city list itself, and copy/legal text that names the pilot on purpose. */
const ALLOWED = new Set<string>([
  'constants/feedRegions.ts',
  'constants/legal.ts',
])

/** Files that still assume Austin, with why. Only shrinks. */
const NOT_YET_CITY_AWARE = new Set<string>([
  'app/(app)/welcome.tsx', // "live in Austin" line for new players
  'constants/banners.ts', // the "piloting in Austin" one-time banner
  'constants/events.ts', // a fixed venue list with Austin addresses
  'app/(app)/book.tsx', // Book a court is Austin-only (Skelly's court calendars); header and time note
  'components/auth/AuthScreen.tsx', // wide-web panel copy
  'components/profile/EditProfileForm.tsx', // "piloting in Austin" note
  'lib/scoresheet/exampleMatch.ts', // the example match's venue
  'utils/courts.ts', // austinNow(): court times in Austin's zone
])

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

/** A city named in code: "Austin" in a string or identifier, or 'austin' as a value. Comments don't count. */
export function namesCity(src: string): boolean {
  const code = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(line => line.replace(/(^|[^:'"`])\/\/.*$/, '$1'))
    .join('\n')
  return /Austin/.test(code) || /['"`]austin['"`]/.test(code)
}

const files = ['app', 'components', 'hooks', 'utils', 'lib', 'contexts', 'constants']
  .flatMap(dir => sources(join(ROOT, dir)))
  .map(file => file.slice(ROOT.length + 1))
  .filter(file => namesCity(readFileSync(join(ROOT, file), 'utf8')))

describe('no hard-coded city (scalability tenet)', () => {
  it('spots a city in code, not in comments', () => {
    expect(namesCity("const where = 'Austin'")).toBe(true)
    expect(namesCity("region === 'austin'")).toBe(true)
    expect(namesCity('function austinNow() {}')).toBe(false)
    expect(namesCity('// courts around Austin')).toBe(false)
    expect(namesCity('/* Austin */ const x = 1')).toBe(false)
    expect(namesCity("const url = 'https://x.test/a'")).toBe(false)
  })

  it('no new file names a city', () => {
    const unexpected = files.filter(f => !ALLOWED.has(f) && !NOT_YET_CITY_AWARE.has(f))
    expect(unexpected).toEqual([])
  })

  it('the not-yet list only shrinks: a file that no longer names a city comes off it', () => {
    const fixed = [...NOT_YET_CITY_AWARE].filter(f => !files.includes(f))
    expect(fixed).toEqual([])
  })
})
