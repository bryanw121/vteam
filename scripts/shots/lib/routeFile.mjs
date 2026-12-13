/**
 * Which app/ file draws a screen's route (#707), by expo-router's file rules: `(group)` folders
 * and `index` add nothing to the URL, `[id]` is one segment, `[...rest]` the rest. A screen opened
 * from a page (Edit club is the club page with a sheet open) is drawn by that page's file, so
 * affected.mjs selects the screen whenever that file changes, whatever its `sources` say
 * (Dec 12 2026: #678 changed the club page, and Edit club's text size was never re-measured).
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const PLATFORM = /\.(web|native|ios|android)$/

/** Every route file under `<root>/app`, as repo paths. */
export function appRouteFiles(root) {
  const out = []
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(name) && !/^[_+]/.test(name)) out.push(relative(root, p).split('\\').join('/'))
    }
  }
  walk(join(root, 'app'))
  return out
}

/** URL segments a route file serves: `[id]` → ':', `[...x]` → '*'. Pure. */
export function routeSegments(file) {
  return file.replace(/^app\//, '').replace(/\.tsx?$/, '').replace(PLATFORM, '')
    .split('/')
    .filter(s => !/^\(.*\)$/.test(s) && s !== 'index')
    .map(s => (/^\[\.\.\..+\]$/.test(s) ? '*' : /^\[.+\]$/.test(s) ? ':' : s))
}

/** The route files (platform variants included) that draw `route`, most specific match only. Pure. */
export function routeFilesFor(route, files) {
  const path = route.split(/[?#]/)[0].split('/').filter(Boolean)
  let best = []
  let bestScore = -1
  for (const f of files) {
    const segs = routeSegments(f)
    const star = segs.indexOf('*')
    const fixed = star === -1 ? segs : segs.slice(0, star)
    if (star === -1 ? fixed.length !== path.length : path.length < fixed.length + 1) continue
    if (!fixed.every((s, i) => s === ':' || s === path[i])) continue
    // Static segments beat dynamic ones, and both beat a catch-all.
    const score = fixed.reduce((n, s) => n + (s === ':' ? 1 : 2), 0) * 2 + (star === -1 ? 1 : 0)
    if (score > bestScore) { best = [f]; bestScore = score } else if (score === bestScore) best.push(f)
  }
  return best
}
