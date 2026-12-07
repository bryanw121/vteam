import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { ANALYTICS_EVENTS, PASSIVE_EVENTS } from '../constants/analytics'
import { quickVisitsLine } from '../utils/metrics'

// Dec 6 2026: admin metrics showed 108 monthly active people with about 36 real ones, because a
// page load alone counted. The server decides who "used" vteam from the events it gets, so the
// list of events the app sends by itself must be the same in the app and in SQL.
const DIR = join(__dirname, '..', 'supabase', 'migrations')

function sqlPassiveEvents(): string[] {
  const files = readdirSync(DIR).filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort()
  for (const f of files.reverse()) {
    const sql = readFileSync(join(DIR, f), 'utf8')
    const m = sql.match(/function public\.metrics_passive_events\(\)[\s\S]*?array\[([\s\S]*?)\]::text\[\]/)
    if (m) return [...m[1].matchAll(/'([a-z_]+)'/g)].map(x => x[1])
  }
  throw new Error('no migration defines metrics_passive_events()')
}

it('the passive events match metrics_passive_events() in SQL', () => {
  expect([...sqlPassiveEvents()].sort()).toEqual([...PASSIVE_EVENTS].sort())
})

it('every passive event is a real event name', () => {
  const names = new Set<string>(Object.values(ANALYTICS_EVENTS))
  expect(PASSIVE_EVENTS.filter(n => !names.has(n))).toEqual([])
})

it('quick visits are shown beside monthly active, never in it', () => {
  expect(quickVisitsLine(33, 54)).toBe('of 33 accounts · 54 quick visits not counted')
  expect(quickVisitsLine(33, 1)).toBe('of 33 accounts · 1 quick visit not counted')
  expect(quickVisitsLine(33, 0)).toBe('of 33 accounts')
  expect(quickVisitsLine(33, undefined)).toBe('of 33 accounts')
})
