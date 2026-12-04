import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'

/**
 * Opening a screen whose code wasn't loaded yet showed a blank page for ~300 ms on web (Dec 3
 * 2026). lib/routePrefetch.web.ts fetches the screens' chunks (listed in lib/routeChunkList.ts) while idle. A new screen must be
 * added there, or listed here with why it waits until it is opened.
 */
const NOT_PRELOADED: Record<string, string> = {
  '(tabs)/(main)/_layout': 'the tab pager: part of the first load',
  '(tabs)/(main)/chat': 'a tab: part of the first load',
  '(tabs)/(main)/clubs': 'a tab: part of the first load',
  '(tabs)/(main)/index': 'a tab: part of the first load',
  '(tabs)/(main)/profile/index': 'a tab: part of the first load',
  '(tabs)/_layout': 'the tabs layout: part of the first load',
  '_layout': 'the app layout: part of the first load',
  'scorekeeper/index': 'experimental, opened from Settings; pulls the scoresheet engine',
  'scorekeeper/new': 'experimental scorekeeper',
  'scorekeeper/simple': 'experimental scorekeeper',
  'scorekeeper/[id]/index': 'experimental scorekeeper',
  'scorekeeper/[id]/sheet': 'experimental scorekeeper (the PDF form, ~700 KB)',
  'scorekeeper/[id]/copy': 'experimental scorekeeper',
  'scores/[id]/keep': 'tournament-desk scorekeeping, a few people on a tournament day',
  'tournament/create': 'the tournament wizard (~45 KB), opened from Host; shows its own loading state',
  'tournament/edit/[id]': 'the tournament wizard, host only',
  'tournament/make-teams/[id]': 'organizers of solo tournaments only',
  '(tabs)/settings/metrics/index': 'admins only',
  '(tabs)/settings/metrics/[id]': 'admins only',
}

const appDir = resolve(__dirname, '../app/(app)')
function routes(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return routes(path)
    return /\.tsx$/.test(name) && !/\.(web|native|ios|android)\.tsx$/.test(name) ? [relative(appDir, path).replace(/\.tsx$/, '')] : []
  })
}

describe('route chunks are fetched ahead on web', () => {
  const source = readFileSync(resolve(__dirname, '../lib/routeChunkList.ts'), 'utf8')
  const prefetch = readFileSync(resolve(__dirname, '../lib/routePrefetch.web.ts'), 'utf8')
  const preloaded = new Set([...source.matchAll(/import\('\.\.\/app\/\(app\)\/([^']+)'\)/g)].map(m => m[1]))

  it('every screen is preloaded or listed with a reason', () => {
    const missing = routes(appDir).filter(r => !preloaded.has(r) && !(r in NOT_PRELOADED))
    expect(missing).toEqual([])
  })

  it('lists only screens that exist', () => {
    const all = new Set(routes(appDir))
    expect([...preloaded, ...Object.keys(NOT_PRELOADED)].filter(r => !all.has(r))).toEqual([])
  })

  it('skips preloading for players saving data', () => {
    expect(prefetch).toMatch(/saveData/)
  })
})
