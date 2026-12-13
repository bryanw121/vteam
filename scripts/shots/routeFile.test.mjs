import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appRouteFiles, routeFilesFor, routeSegments } from './lib/routeFile.mjs'
import { SCREENS } from './screens.mjs'
import { affectedScreens } from './affected.mjs'

const files = appRouteFiles(process.cwd())

test('route files read like expo-router: groups and index add nothing, [id] is one segment', () => {
  assert.deepEqual(routeSegments('app/(app)/(tabs)/(main)/index.tsx'), [])
  assert.deepEqual(routeSegments('app/(app)/club/[id].tsx'), ['club', ':'])
  assert.deepEqual(routeSegments('app/(app)/event/[id].web.tsx'), ['event', ':'])
  assert.deepEqual(routeSegments('app/(app)/scores/[id]/keep.tsx'), ['scores', ':', 'keep'])
})

test('a static segment beats a dynamic one', () => {
  assert.deepEqual(routeFilesFor('/club/create', files), ['app/(app)/club/create.tsx'])
  assert.deepEqual(routeFilesFor('/club/abc-123?tab=games', files), ['app/(app)/club/[id].tsx'])
})

test('every screen in screens.mjs is drawn by a route file (#707)', () => {
  const missing = Object.entries(SCREENS).filter(([, s]) => routeFilesFor(s.route, files).length === 0).map(([n, s]) => `${n} ${s.route}`)
  assert.deepEqual(missing, [])
})

test('a change to a page re-checks every screen opened from it, even ones that don\'t list it (#707)', () => {
  const hit = affectedScreens(['app/(app)/club/[id].tsx'])
  for (const n of ['club-detail', 'club-edit', 'club-style']) assert.ok(hit.includes(n), n)
})
