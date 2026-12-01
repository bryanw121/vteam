/**
 * Tab addresses on phone browsers go through setTabAddress (lib/tabAddress): `router.replace`
 * to a tab's path swapped the whole tabs group, so every filter, sheet close and tab switch
 * rebuilt all four tab screens and the screen flickered (Dec 1 2026). This fails on a new
 * `router.replace` to a tab path; the browser side is scripts/shots/keep-mounted-flow.mjs.
 */
import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'

const ROOT = join(__dirname, '..')
const DIRS = ['app', 'components', 'hooks', 'contexts', 'lib', 'utils']

/** Places that may replace to a tab on purpose, with why. */
const ALLOWED: Record<string, string> = {
  'app/(app)/_layout.tsx': 'wide-web sidebar: each tab is its own route there (Slot), so a switch is a new screen anyway',
  'app/(app)/(tabs)/_layout.tsx': 'leaving a stack screen (settings, a profile) for a tab resets the stack',
  'contexts/tour.tsx': 'a tour moving tabs without the pager shell (wide web), same as the sidebar',
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

const TAB_REPLACE = /router\.replace\([^)]*(tabParams|tabPath|TABS\[|tab\.path)/

describe('tab addresses keep the tab screens mounted', () => {
  it('no router.replace to a tab path outside setTabAddress', () => {
    const bad = DIRS.flatMap(d => files(join(ROOT, d)))
      .map(p => p.slice(ROOT.length + 1))
      .filter(rel => !(rel in ALLOWED) && TAB_REPLACE.test(readFileSync(join(ROOT, rel), 'utf8')))
    expect(bad).toEqual([])
  })

  it('setTabAddress navigates (params on the same route), never replaces', () => {
    const src = readFileSync(join(ROOT, 'lib/tabAddress.ts'), 'utf8')
    expect(src).toMatch(/router\.navigate\(href\)/)
    expect(src).not.toMatch(/router\.replace\(/)
  })
})
