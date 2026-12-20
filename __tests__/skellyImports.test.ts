// vteam reads Skelly only through its API (/v1, with a partner key: Skelly #330, Dec 2026). Skelly
// stops publishing whole-city files to GitHub Pages, so an import still pointing there would
// quietly stop getting rows. The newest definition of each import function must not name GitHub
// Pages or raw GitHub files. (The app's court fallback, constants/schelagg.ts, moves when Skelly
// has a courts route.)
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'

const MIGRATIONS = join(__dirname, '..', 'supabase', 'migrations')
const PAGES = /github\.io|raw\.githubusercontent\.com/

const newestDefinition = (fn: string) => {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort()
  for (const f of files.reverse()) {
    const text = readFileSync(join(MIGRATIONS, f), 'utf8')
    const at = text.indexOf(`create or replace function public.${fn}(`)
    if (at >= 0) return { file: f, body: text.slice(at, text.indexOf('$$;', text.indexOf('$$', at) + 2)) }
  }
  throw new Error(`${fn} is not defined in any migration`)
}

describe('Skelly imports go through /v1', () => {
  it.each(['ingest_schelagg_feed', 'ingest_schelagg_programs', 'skelly_v1'])('%s does not read GitHub Pages', (fn) => {
    const { file, body } = newestDefinition(fn)
    expect({ file, pages: PAGES.test(body) }).toEqual({ file, pages: false })
  })
})

// Skelly's free database wakes for each call and stays up about five minutes, against a budget of
// 96 five-minute slots a day (Skelly #490). Imports at :25 and :40 woke it twice an hour, 36 slots
// a day; every job that calls Skelly runs in one minute, so it wakes once (Dec 20 2026).
const SKELLY_FN = /ingest_schelagg_|skelly_/
const newestSchedules = () => {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort()
  const jobs = new Map<string, string>()
  for (const f of files) {
    const text = readFileSync(join(MIGRATIONS, f), 'utf8')
    for (const m of text.matchAll(/cron\.schedule\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'/g)) {
      if (SKELLY_FN.test(m[3])) jobs.set(m[1], m[2])
    }
  }
  return jobs
}

describe('Skelly imports share one slot', () => {
  it('every job that calls Skelly runs in the same minute', () => {
    const jobs = newestSchedules()
    expect(jobs.size).toBeGreaterThanOrEqual(2)
    const minutes = new Set([...jobs.values()].map((schedule) => schedule.split(/\s+/)[0]))
    expect({ jobs: Object.fromEntries(jobs), minutes: minutes.size }).toEqual({ jobs: Object.fromEntries(jobs), minutes: 1 })
  })
})
