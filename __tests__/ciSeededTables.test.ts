import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

// CI's pgTAP database is beta's schema dump (no rows) plus the tables copied in ci.yml's
// `for tbl in ...` loop. A table a migration fills with fixed rows (`insert into public.x ... values`)
// is empty in CI unless it is copied, so tests that depend on those rows fail on every PR.
// Dec 12 2026: #683 seeded public.blocked_terms, CI left it empty, the filter matched nothing,
// and main plus every open PR went red on objectionable_text.test.sql.
const ROOT = join(__dirname, '..')
const MIGRATIONS = join(ROOT, 'supabase', 'migrations')

// Seeded tables CI doesn't need copied, each with the reason.
const NOT_COPIED: Record<string, string> = {
  'public.applied_migrations': 'migration ledger; note_migration fills it as migrations run',
  'public.alert_job_expectations': 'alerting config; no pgTAP test reads the seeded rows',
}

function seededTables(): Set<string> {
  const seeded = new Set<string>()
  for (const f of readdirSync(MIGRATIONS)) {
    if (!f.endsWith('.sql') || f.endsWith('.down.sql')) continue
    const sql = readFileSync(join(MIGRATIONS, f), 'utf8')
      .replace(/\$([a-z_]*)\$[\s\S]*?\$\1\$/gi, '') // function bodies
      .replace(/--[^\n]*/g, '')
    for (const m of sql.matchAll(/insert\s+into\s+(public\.\w+)[^;]*?\bvalues\b/gi)) {
      seeded.add(m[1].toLowerCase())
    }
  }
  return seeded
}

function copiedTables(): Set<string> {
  const yml = readFileSync(join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8')
  const loop = yml.match(/for tbl in ([^;]+); do/)
  if (!loop) throw new Error('ci.yml no longer has the `for tbl in ...` copy loop')
  return new Set(loop[1].trim().split(/\s+/))
}

it('every table a migration seeds is copied into the CI database', () => {
  const copied = copiedTables()
  const missing = [...seededTables()].filter(t => !copied.has(t) && !(t in NOT_COPIED)).sort()
  expect(missing).toEqual([])
})

it('the exceptions list only names tables that are still seeded', () => {
  const seeded = seededTables()
  expect(Object.keys(NOT_COPIED).filter(t => !seeded.has(t))).toEqual([])
})
