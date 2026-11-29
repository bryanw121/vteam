import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

/**
 * Every Back goes through `navigateBack(router, fallback)` (lib/backNav). On wide web the tabs and
 * settings share a Slot, so a bare `router.back()` sent Back from any Settings page to Events
 * (Nov 28 2026); `navigateBack` steps back in the browser's history when the page before is
 * vteam's, and goes to the screen's parent otherwise. scripts/shots/back-flow.mjs checks the
 * result in a browser.
 */
const ROOT = join(__dirname, '..')
const DIRS = ['app', 'components', 'hooks', 'contexts', 'utils', 'lib']
const ALLOWED: Record<string, string> = {
  'lib/backNav.ts': 'the one place that calls router.back()',
  // Not a Back button: an index route that steps straight out of itself on the way back from a page.
  'app/(app)/(tabs)/settings/index.tsx': 'redirects out of an empty route; no Back control',
}

/** The source without comments, so a comment that mentions router.back() isn't a call. */
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/.*$/gm, '')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

describe('Back goes through navigateBack', () => {
  const offenders = DIRS.flatMap(d => files(join(ROOT, d)))
    .map(p => relative(ROOT, p).split('\\').join('/'))
    .filter(p => !(p in ALLOWED))
    .filter(p => /\b(router|navigation)\.(back|goBack|canGoBack)\(/.test(code(readFileSync(join(ROOT, p), 'utf8'))))

  it('no screen calls router.back() / canGoBack() itself', () => {
    expect(offenders).toEqual([])
  })
})
