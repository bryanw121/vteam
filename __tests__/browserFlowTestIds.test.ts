import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'

// #444: on Nov 29 #441 moved the Leagues link into the Filter sheet, and the
// deploy-skew browser flow, which still looked for it on Events, turned main
// red. Browser flows, e2e specs and Maestro flows find controls by testID, so a
// testID the app no longer renders makes a check fail (or, worse, pass without
// looking) only when that browser job runs. This file scan fails on the PR that
// renames or removes one: every testID those checks name must be one the app
// declares, literally, as a template (`feed-day-${date}`), or through a
// `testIdPrefix` / `testIDPrefix` prop (`profile-points-count`).
const ROOT = resolve(__dirname, '..')

/** Where the app declares testIDs. */
const APP_DIRS = ['app', 'components', 'hooks', 'constants', 'contexts', 'lib', 'utils']
/** Where checks name them. */
const CHECK_DIRS = ['scripts', 'e2e']

/**
 * testIDs a check names that the scan can't find in the app, with why.
 * Keep it short: an entry here is a check the scan can't protect.
 */
const KNOWN_DYNAMIC: Record<string, string> = {}

function files(dir: string, exts: RegExp): string[] {
  const full = join(ROOT, dir)
  let entries: string[]
  try { entries = readdirSync(full) } catch { return [] }
  return entries.flatMap(name => {
    if (name === 'node_modules' || name.startsWith('.')) return []
    const path = join(full, name)
    if (statSync(path).isDirectory()) return files(relative(ROOT, path), exts)
    return exts.test(name) ? [path] : []
  })
}

const ID = String.raw`[A-Za-z][\w:.-]*`

/** What the app can render: exact ids, and patterns for ids built with `${…}`. */
export function declaredTestIds(sources: string[]): { exact: Set<string>; patterns: RegExp[] } {
  const exact = new Set<string>()
  const templates: string[] = []
  const prefixes = new Set<string>()
  let usesBarePrefix = false
  for (const src of sources) {
    // web-only DOM: data-testid="x"
    for (const m of src.matchAll(new RegExp(String.raw`data-testid\s*=\s*\{?\s*['"](${ID})['"]`, 'g'))) exact.add(m[1])
    // the prefix prop as the id itself: testID={testIDPrefix}
    if (/\btest(?:ID|Id)\s*=\s*\{\s*test(?:ID|Id)Prefix\s*\}/.test(src)) usesBarePrefix = true
    // testID="x", testID={'x'}, testID: 'x', testId: "x", readyTestId-style keys in config objects
    for (const m of src.matchAll(new RegExp(String.raw`\btest(?:ID|Id)\s*[=:]\s*\{?\s*['"](${ID})['"]`, 'g'))) exact.add(m[1])
    // a prop handed on to a child's testID: titleTestID="event-hero-title", chipTestID="tournament-status" (#623)
    for (const m of src.matchAll(new RegExp(String.raw`\b[a-z]\w*Test(?:ID|Id)\s*=\s*\{?\s*['"](${ID})['"]`, 'g'))) exact.add(m[1])
    // ternaries: testID={on ? 'a' : 'b'}
    for (const m of src.matchAll(/\btest(?:ID|Id)\s*=\s*\{([^}`\n]*)\}/g)) {
      for (const s of m[1].matchAll(new RegExp(String.raw`['"](${ID})['"]`, 'g'))) exact.add(s[1])
    }
    // templates: testID={`feed-day-${date}`}, testID: `x-${y}`, and inside ternaries
    for (const m of src.matchAll(/\btest(?:ID|Id)\s*[=:]\s*\{?[^`\n]{0,80}?`([^`\n]*)`/g)) templates.push(m[1])
    // prefix props: testIdPrefix = 'profile' (default) and testIdPrefix="user-profile" (call site)
    for (const m of src.matchAll(new RegExp(String.raw`\btest(?:ID|Id)Prefix\s*[=:]\s*\{?\s*['"](${ID})['"]`, 'g'))) prefixes.add(m[1])
    // unions in prop types: testIdPrefix?: 'profile' | 'user-profile'
    for (const m of src.matchAll(/\btest(?:ID|Id)Prefix\??\s*:\s*((?:\s*\|?\s*'[\w-]+')+)/g)) {
      for (const s of m[1].matchAll(/'([\w-]+)'/g)) prefixes.add(s[1])
    }
  }
  if (usesBarePrefix) for (const p of prefixes) exact.add(p)
  const patterns: RegExp[] = []
  for (const t of templates) {
    const parts = t.split(/\$\{([^}]*)\}/)
    // A template that starts with a prefix prop: try each known prefix value.
    const lead = parts.length > 1 && parts[0] === '' && /prefix/i.test(parts[1])
    const build = (head: string) => {
      let re = '^' + head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      for (let i = lead ? 2 : 1; i < parts.length; i++) {
        re += i % 2 === 1 ? '.+' : parts[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      }
      return new RegExp(re + '$')
    }
    if (lead) for (const p of prefixes) patterns.push(build(p))
    else if (parts[0] !== '') patterns.push(build(parts[0]))
  }
  return { exact, patterns }
}

/** The testIDs a browser flow, e2e spec or Maestro flow names, with where. */
export function referencedTestIds(file: string, src: string): string[] {
  const ids: string[] = []
  const add = (re: RegExp) => { for (const m of src.matchAll(re)) ids.push(m[1]) }
  if (file.endsWith('.yaml') || file.endsWith('.yml')) {
    add(new RegExp(String.raw`^\s*-?\s*id:\s*["']?(${ID})["']?\s*$`, 'gm'))
    return ids
  }
  add(new RegExp(String.raw`getByTestId\(\s*['"](${ID})['"]`, 'g'))
  add(new RegExp(String.raw`data-testid=\\?["'](${ID})\\?["']`, 'g'))
  // scripts/shots/screens.mjs: { tap: 'x' }, readyTestId: 'x'
  add(new RegExp(String.raw`\b(?:tap|readyTestId)\s*:\s*['"](${ID})['"]`, 'g'))
  // A template's fixed head: getByTestId(`feed-city-${x}`) names a feed-city-… id.
  for (const m of src.matchAll(new RegExp(String.raw`getByTestId\(\s*\`(${ID})\$\{`, 'g'))) ids.push(m[1] + '\u0000')
  return ids
}

function known(id: string, declared: { exact: Set<string>; patterns: RegExp[] }): boolean {
  if (id.endsWith('\u0000')) {
    // A template in a check: some declared id or pattern must start with its head.
    const head = id.slice(0, -1)
    return [...declared.exact].some(e => e.startsWith(head)) || declared.patterns.some(p => p.source.startsWith('^' + head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
  return declared.exact.has(id) || declared.patterns.some(p => p.test(id))
}

describe('browser checks name testIDs the app still renders (#444)', () => {
  const appSources = APP_DIRS.flatMap(d => files(d, /\.(tsx?|js)$/)).filter(f => !f.includes('__tests__')).map(f => readFileSync(f, 'utf8'))
  const declared = declaredTestIds(appSources)
  const checks = CHECK_DIRS.flatMap(d => files(d, /\.(mjs|ts|js|ya?ml)$/))

  it('finds the checks and the app ids', () => {
    expect(declared.exact.size).toBeGreaterThan(100)
    expect(checks.some(f => f.endsWith('deploy-skew-flow.mjs'))).toBe(true)
  })

  it('every testID a check names is declared in the app', () => {
    const missing: string[] = []
    for (const file of checks) {
      for (const id of referencedTestIds(file, readFileSync(file, 'utf8'))) {
        const shown = id.replace('\u0000', '${…}')
        if (!known(id, declared) && !(shown in KNOWN_DYNAMIC)) missing.push(`${relative(ROOT, file)}: ${shown}`)
      }
    }
    expect([...new Set(missing)]).toEqual([])
  })

  // #775: the New game menu was reworded and the page flow, still tapping "Open Play", failed only in CI.
  it('a browser flow taps controls by testID, never by their words', () => {
    // Shrink-only, by the words tapped: a chat's name and two older taps.
    const BY_WORDS = ["cancel-game-flow.mjs: 'Cancel game'", "chat-unread-flow.mjs: 'Jordan'", "stability-flow.mjs: 'Check out our tour'"]
    const found = files('scripts/shots', /-flow\.mjs$/).flatMap(f =>
      [...readFileSync(f, 'utf8').matchAll(/getByText\(('[^']*'|\/[^\n]*?\/\w*)[^\n]*\.click\(/g)].map(m => `${relative(join(ROOT, 'scripts/shots'), f)}: ${m[1]}`))
    expect(found.sort()).toEqual(BY_WORDS)
  })

  it('KNOWN_DYNAMIC only lists ids the scan really cannot see', () => {
    for (const id of Object.keys(KNOWN_DYNAMIC)) expect(known(id, declared)).toBe(false)
  })

  it('catches a renamed testID', () => {
    const app = declaredTestIds(['<Pressable testID="leagues-link" />', 'testID={`feed-day-${d}`}', "testIdPrefix = 'profile'", 'testID={`${testIdPrefix}-points-count`}'])
    expect(known('leagues-link', app)).toBe(true)
    expect(known('leagues-link-old', app)).toBe(false)
    expect(known('feed-day-2026-11-29', app)).toBe(true)
    expect(known('profile-points-count', app)).toBe(true)
    expect(known('other-points-count', app)).toBe(false)
    expect(referencedTestIds('flow.mjs', "page.getByTestId('leagues-link')")).toEqual(['leagues-link'])
    expect(referencedTestIds('flow.yaml', '- tapOn:\n    id: "leagues-link"\n')).toEqual(['leagues-link'])
  })
})
