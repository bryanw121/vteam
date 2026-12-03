import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'

// Dec 3 2026: payment_stores is readable column by column (`grant select (…)`), and two columns
// added later (removed_at, can_read_refunds) were never granted. The app's store read asked for
// them, every read failed with "permission denied", and Settings → Payments showed no store right
// after one was connected. For every table the migrations grant column by column, each column an
// app read names must be in a grant to the role that reads it.
const ROOT = join(__dirname, '..')
const MIGRATIONS = join(ROOT, 'supabase/migrations')

function columnGrants(): Map<string, Set<string>> {
  const grants = new Map<string, Set<string>>()
  const files = readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort()
  for (const f of files) {
    const sql = readFileSync(join(MIGRATIONS, f), 'utf8')
    for (const m of sql.matchAll(/grant\s+select\s*\(([^)]*)\)\s*on\s+(?:table\s+)?public\.(\w+)\s+to\s+([^;]*);/gi)) {
      if (!/authenticated/.test(m[3])) continue
      const set = grants.get(m[2]) ?? new Set<string>()
      for (const c of m[1].split(',')) set.add(c.trim())
      grants.set(m[2], set)
    }
  }
  return grants
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === 'node_modules' ? [] : sources(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

it('every column the app reads from a column-granted table is granted', () => {
  const grants = columnGrants()
  const missing: string[] = []
  for (const dir of ['app', 'components', 'hooks', 'lib', 'utils']) {
    for (const f of sources(join(ROOT, dir))) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/\.from\('(\w+)'\)\s*\.select\('([^']*)'\)([^\n]*)/g)) {
        const granted = grants.get(m[1])
        if (!granted) continue
        const cols = m[2].split(',').map(c => c.trim()).filter(c => c && !c.includes('(') && c !== '*')
        // Filters name columns too (.is('removed_at', null), .eq('club_id', …)).
        for (const fm of m[3].matchAll(/\.(?:eq|neq|is|in|gt|gte|lt|lte|order)\('(\w+)'/g)) cols.push(fm[1])
        for (const c of cols) if (!granted.has(c)) missing.push(`${f.replace(ROOT + '/', '')}: ${m[1]}.${c}`)
      }
    }
  }
  expect(missing).toEqual([])
})
