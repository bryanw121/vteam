// node --test scripts/shots/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createDb, parseSelect } from './lib/postgrest.mjs'
import { parseRelationships } from './lib/schema.mjs'
import { affectedScreens, globToRegExp } from './affected.mjs'
import { DEFAULT_SCREENS, SCREENS } from './screens.mjs'
import { buildFixtures, VIEWS } from './fixtures/index.mjs'

const SCHEMA = `
      events: {
        Row: {
          id: string
        }
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          id: string
        }
        Relationships: []
      }
      event_attendees: {
        Row: {
          id: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
`

function db() {
  return createDb({
    relationships: parseRelationships(SCHEMA),
    tables: {
      profiles: [{ id: 'u1', username: 'maya' }, { id: 'u2', username: 'jo' }],
      events: [
        { id: 'e1', title: 'Sand', created_by: 'u1', event_date: '2026-10-30T21:00:00', cancelled_at: null, price: 0 },
        { id: 'e2', title: 'Indoor', created_by: 'u2', event_date: '2026-11-02T01:30:00', cancelled_at: null, price: 5 },
        { id: 'e3', title: 'Gone', created_by: 'u2', event_date: '2026-10-31T00:00:00', cancelled_at: '2026-10-29T00:00:00Z', price: 5 },
      ],
      event_attendees: [
        { event_id: 'e1', user_id: 'u1', status: 'attending' },
        { event_id: 'e1', user_id: 'u2', status: 'waitlisted' },
        { event_id: 'e2', user_id: 'u2', status: 'attending' },
      ],
    },
    views: { event_attendees_attending: rowsOf => rowsOf('event_attendees').filter(r => r.status === 'attending') },
  })
}

test('parseRelationships keeps each FK on its own table, empty lists included', () => {
  const rels = parseRelationships(SCHEMA)
  assert.deepEqual(rels.map(r => `${r.table}.${r.columns[0]}->${r.refTable}`), [
    'events.created_by->profiles', 'event_attendees.event_id->events', 'event_attendees.user_id->profiles',
  ])
})

test('parseSelect handles aliases, hints, inner joins and counts', () => {
  const items = parseSelect('id, host:profiles!events_created_by_fkey!inner(id, username), event_attendees(count), data->>kind')
  assert.equal(items[1].key, 'host')
  assert.equal(items[1].hint, 'events_created_by_fkey')
  assert.equal(items[1].inner, true)
  assert.equal(items[2].children[0].col, 'count')
  assert.equal(items[3].key, 'kind')
})

test('filters, timestamp comparison, order and embeds', () => {
  const { rows } = db().query('events', new URLSearchParams([
    ['select', 'id, title, profiles!events_created_by_fkey(username), event_attendees_attending(count), mine:event_attendees(user_id, status)'],
    ['event_date', 'gte.2026-10-30T00:00:00.000Z'], ['cancelled_at', 'is.null'], ['order', 'event_date.desc'], ['mine.user_id', 'eq.u1'],
  ]))
  assert.deepEqual(rows.map(r => r.id), ['e2', 'e1'])
  assert.equal(rows[1].profiles.username, 'maya')
  assert.deepEqual(rows[1].event_attendees_attending, [{ count: 1 }])
  assert.deepEqual(rows[1].mine, [{ user_id: 'u1', status: 'attending' }])
  assert.deepEqual(rows[0].mine, [])
})

test('!inner embed filters parents; or= and in.; limit/offset; total for counts', () => {
  const d = db()
  const inner = d.query('events', new URLSearchParams([['select', 'id, event_attendees!inner(user_id)'], ['event_attendees.user_id', 'eq.u2']]))
  assert.deepEqual(inner.rows.map(r => r.id), ['e1', 'e2'])
  const or = d.query('events', new URLSearchParams([['select', 'id'], ['or', '(price.eq.0,title.ilike.*gone*)']]))
  assert.deepEqual(or.rows.map(r => r.id), ['e1', 'e3'])
  const paged = d.query('events', new URLSearchParams([['select', 'id'], ['id', 'in.(e1,e2,e3)'], ['order', 'id.asc'], ['limit', '1'], ['offset', '1']]))
  assert.deepEqual(paged.rows.map(r => r.id), ['e2'])
  assert.equal(paged.total, 3)
})

test('writes change what later reads see; unknown tables are empty', () => {
  const d = db()
  const ins = d.write('POST', 'event_attendees', new URLSearchParams([['select', 'user_id, status']]), { event_id: 'e2', user_id: 'u1', status: 'attending' }, 'return=representation')
  assert.deepEqual(ins.rows, [{ user_id: 'u1', status: 'attending' }])
  d.write('PATCH', 'events', new URLSearchParams([['id', 'eq.e1']]), { title: 'Sand 2' }, '')
  d.write('DELETE', 'events', new URLSearchParams([['id', 'eq.e3']]), null, '')
  const { rows } = d.query('events', new URLSearchParams([['select', 'id, title, event_attendees_attending(count)'], ['order', 'id']]))
  assert.deepEqual(rows, [{ id: 'e1', title: 'Sand 2', event_attendees_attending: [{ count: 1 }] }, { id: 'e2', title: 'Indoor', event_attendees_attending: [{ count: 2 }] }])
  assert.deepEqual(d.query('brand_new_table', new URLSearchParams()).rows, [])
})

test('fixtures: every upcoming event is after now and the world is consistent', () => {
  const now = new Date('2026-10-29T15:00:00Z')
  const f = buildFixtures(now)
  const ids = new Set(f.profiles.map(p => p.id))
  for (const a of f.event_attendees) assert.ok(ids.has(a.user_id), `attendee ${a.user_id} has a profile`)
  const eventIds = new Set(f.events.map(e => e.id))
  for (const a of f.event_attendees) assert.ok(eventIds.has(a.event_id))
  assert.ok(f.tournaments.some(t => new Date(t.start_date) > now))
  const d = createDb({ tables: f, views: VIEWS })
  assert.ok(d.rowsOf('event_attendees_attending').length > 0)
})

test('globs: route brackets and parentheses are literal', () => {
  assert.ok(globToRegExp('app/(app)/event/**').test('app/(app)/event/[id].tsx'))
  assert.ok(globToRegExp('app/(app)/club/[id].tsx').test('app/(app)/club/[id].tsx'))
  assert.ok(!globToRegExp('app/(app)/club/[id].tsx').test('app/(app)/club/i.tsx'))
  assert.ok(globToRegExp('**/*.md').test('README.md'))
  assert.ok(globToRegExp('utils/feed*.ts').test('utils/feedItems.ts'))
})

test('affected: specific files pick their screens, shared files the defaults, tests nothing', () => {
  assert.deepEqual(affectedScreens(['app/(app)/(tabs)/settings/display.tsx']), ['settings-display'])
  assert.ok(affectedScreens(['components/tournament/ResultsTab.tsx']).includes('tournament-results'))
  assert.deepEqual(affectedScreens(['__tests__/x.test.ts', 'supabase/migrations/1_x.sql', 'docs/a.md']), [])
  const shared = affectedScreens(['constants/theme.ts'])
  for (const s of DEFAULT_SCREENS) assert.ok(shared.includes(s))
  assert.ok(affectedScreens(['components/SomethingNew.tsx']).includes('events-feed'))
  for (const s of DEFAULT_SCREENS) assert.ok(SCREENS[s], `default screen ${s} exists`)
})

// ── Startup guard (#225) ───────────────────────────────────────────────────
import { compareStartup, describeRequest, duplicates, newReads } from './lib/startupBudget.mjs'

test('startup: a read is named by table and select, not by its filters', () => {
  assert.equal(describeRequest('GET', 'https://x.supabase.co/rest/v1/profiles?select=id,username&id=eq.1'), 'GET profiles select=id,username')
  assert.equal(describeRequest('POST', 'https://x.supabase.co/rest/v1/rpc/get_feed_span'), 'POST rpc/get_feed_span')
})

test('startup: duplicates and new reads', () => {
  assert.deepEqual(duplicates(['a', 'b', 'a', 'c', 'a']), ['a'])
  assert.deepEqual(newReads(['a', 'b'], ['a', 'b', 'b', 'c']), ['b', 'c'])
})

test('startup: over budget, a new duplicate and slow paint fail; fewer reads only suggest lowering', () => {
  const budget = { events: { paintMs: 1000, requests: 2, allowedDuplicates: ['GET tags'], requestList: ['GET tags', 'GET tags'] } }
  const ok = compareStartup(budget, { events: { paintMs: 500, requests: 2, duplicates: ['GET tags'], requestList: ['GET tags', 'GET tags'] } })
  assert.deepEqual(ok.failures, [])
  const more = compareStartup(budget, { events: { paintMs: 500, requests: 3, duplicates: ['GET tags'], requestList: ['GET tags', 'GET tags', 'GET profiles'] } })
  assert.match(more.failures[0], /3 reads, budget 2\. New: GET profiles/)
  const dupe = compareStartup(budget, { events: { paintMs: 500, requests: 2, duplicates: ['GET x'], requestList: ['GET x', 'GET x'] } })
  assert.match(dupe.failures.join(), /sent twice: GET x/)
  const slow = compareStartup(budget, { events: { paintMs: 1500, requests: 2, duplicates: ['GET tags'], requestList: ['GET tags', 'GET tags'] } })
  assert.match(slow.failures[0], /1500 ms, budget 1000 ms/)
  const never = compareStartup(budget, { events: { paintMs: null, requests: 2, duplicates: ['GET tags'], requestList: ['GET tags', 'GET tags'] } })
  assert.match(never.failures[0], /never painted/)
  const fewer = compareStartup(budget, { events: { paintMs: 500, requests: 1, duplicates: [], requestList: ['GET tags'] } })
  assert.deepEqual(fewer.failures, [])
  assert.match(fewer.notes[0], /lower it/)
  assert.match(compareStartup({}, { x: { paintMs: 1, requests: 1, duplicates: [], requestList: [] } }).notes[0], /no budget yet/)
})

// #528: CI runs strict: a saved read is banked in the PR that saved it; a fast paint never fails.
test('startup strict: fewer reads than the budget fail, faster paint does not', () => {
  const budget = { events: { paintMs: 1000, requests: 2, allowedDuplicates: [], requestList: ['GET a', 'GET b'] } }
  const fewer = compareStartup(budget, { events: { paintMs: 300, requests: 1, duplicates: [], requestList: ['GET a'] } }, { strict: true })
  assert.match(fewer.failures[0], /1 reads, budget 2: lower it/)
  const fast = compareStartup(budget, { events: { paintMs: 100, requests: 2, duplicates: [], requestList: ['GET a', 'GET b'] } }, { strict: true })
  assert.deepEqual(fast.failures, [])
})

test('CI runs the a11y, UI consistency and startup checks strict (#528)', () => {
  const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8')
  for (const step of ['npm run a11y -- ', 'scripts/shots/ui-consistency-flow.mjs', 'scripts/shots/startup-budget.mjs']) {
    const line = ci.split('\n').find(l => l.includes('run:') && l.includes(step))
    assert.ok(line, `ci.yml runs ${step}`)
    assert.match(line, /--strict\b/, `ci.yml runs ${step} with --strict`)
  }
})

test('apply-baseline maps a CI file to the committed one', async () => {
  const { targetName } = await import('./apply-baseline.mjs')
  assert.equal(targetName('/x/a11y-report/a11y-baseline.next.json'), 'a11y-baseline.json')
  assert.equal(targetName('ui-consistency/ui-consistency-baseline.next.json'), 'ui-consistency-baseline.json')
  assert.equal(targetName('summary.md'), null)
})

// #421: a screen that never shows its ready state is a failure, not a pass.
import { readyFailures } from './capture.mjs'

test('readyFailures names every screen that never reached its ready state', () => {
  const results = [
    { screen: 'event-past-recap', size: 'mobile', ready: false },
    { screen: 'event-past-recap', size: 'desktop', ready: true },
    { screen: 'events-feed-link', size: 'desktop', ready: false },
    { screen: 'profile-own-guest', size: 'mobile', ready: null },
  ]
  assert.deepEqual(readyFailures(results), [
    `event-past-recap (mobile): never showed "${SCREENS['event-past-recap'].ready}"`,
    `events-feed-link (desktop): never showed testID "${SCREENS['events-feed-link'].readyTestId}"`,
  ])
})

test('every screen waits for one thing: ready text or a testID, not both', () => {
  for (const [name, s] of Object.entries(SCREENS)) {
    assert.ok(!(s.ready && s.readyTestId), `${name} has both ready and readyTestId`)
    if (s.ready !== undefined) assert.ok(typeof s.ready === 'string' && s.ready.trim(), `${name}: empty ready text`)
  }
})

test('the recap screen is not the no-show screen (#421: they shared an event, so the recap was never shown)', () => {
  assert.notEqual(SCREENS['event-past-recap'].route, SCREENS['event-details-noshow'].route)
})

// #783: the same build gives the same pictures.
import { screenSeed, seedRandom, unmockedReads } from './capture.mjs'
import { pairRuns } from './repeat-flow.mjs'

test('a screen\'s seeded Math.random repeats, and screens get their own sequences', () => {
  const draw = name => {
    const real = Math.random
    try { seedRandom(screenSeed(name)); return [Math.random(), Math.random(), Math.random()] } finally { Math.random = real }
  }
  assert.deepEqual(draw('event-people-balanced'), draw('event-people-balanced'))
  assert.notDeepEqual(draw('event-people-balanced'), draw('event-details'))
  for (const v of draw('x')) assert.ok(v >= 0 && v < 1)
})

test('only unmocked tables and RPCs count as unmocked reads', () => {
  const found = unmockedReads([{ screen: 'a', size: 'mobile', misses: ['table friendships', 'rpc award_my_badges', 'other /storage/v1/x'] }, { screen: 'b', size: 'desktop', misses: [] }])
  assert.deepEqual(found, ['a (mobile): table friendships', 'a (mobile): rpc award_my_badges'])
})

test('the tables screens read but the fixtures leave empty are declared', () => {
  const f = buildFixtures(new Date('2026-12-24T18:00:00Z'))
  for (const t of ['friendships', 'friend_requests', 'point_balances', 'point_events', 'tournament_trophies', 'badge_art', 'tournament_clubs', 'tournament_divisions', 'payment_refund_requests']) assert.ok(Array.isArray(f[t]), t)
})

test('the repeat flow pairs the two runs by screen and size', () => {
  const one = [{ screen: 'event-details', size: 'mobile', file: '/1/a.png' }, { screen: 'event-details', size: 'desktop', file: null }]
  const two = [{ screen: 'event-details', size: 'mobile', file: '/2/a.png' }, { screen: 'event-details', size: 'desktop', file: '/2/b.png' }]
  const pairs = pairRuns(one, two, '/out')
  assert.equal(pairs.length, 1)
  assert.equal(pairs[0].before, '/1/a.png')
  assert.equal(pairs[0].compare, '/out/event-details-compare.png')
})

test('startup reads are counted on a fixed day, not today', async () => {
  // Sat Dec 26 2026, evening: the feed asked for January too, and every pull request failed on it.
  const { readFile: read } = await import('node:fs/promises')
  const src = await read(new URL('./startup-budget.mjs', import.meta.url), 'utf8')
  const day = /READS_DAY = '\d{4}-\d{2}-(\d{2})'/.exec(src)
  assert.ok(day && Number(day[1]) >= 10 && Number(day[1]) <= 18, 'a day whose week is far from both ends of its month')
  assert.match(src, /async function countReads\(of\) \{\n\s*const entry = \{ \.\.\.of, day: of\.day \?\? READS_DAY \}/)
})
