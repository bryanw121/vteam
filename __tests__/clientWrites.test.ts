import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'

// Dec 4 2026 (#489, #495): the app wrote rows the server had never allowed. Badges (no INSERT
// policy on user_badges), comment edits (no UPDATE policy on event_comments), and the co-host and
// join-request notifications (no INSERT grant on notifications) were all refused, silently, for
// months. Every table the app writes to directly is listed, by operation, in
// supabase/tests/client_writes.test.sql, which checks on the real schema that each one has a grant
// and a policy that allow it. A new direct write fails here until it is added there, and fails
// there until the server allows it.
const ROOT = join(__dirname, '..')
const PGTAP = join(ROOT, 'supabase/tests/client_writes.test.sql')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === 'node_modules' ? [] : sources(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

/** Every `table.op` the app writes directly. An upsert that ignores duplicates only inserts. */
export function clientWrites(): Set<string> {
  const out = new Set<string>()
  for (const dir of ['app', 'components', 'contexts', 'hooks', 'lib', 'utils']) {
    for (const f of sources(join(ROOT, dir))) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/\.from\(\s*'(\w+)'\s*\)\s*\.(insert|upsert|update|delete)\(/g)) {
        const [, table, op] = m
        if (op === 'upsert') {
          const call = src.slice(m.index!, m.index! + 400)
          out.add(`${table}.insert`)
          if (!/ignoreDuplicates:\s*true/.test(call.slice(0, call.indexOf('\n    )') > 0 ? call.indexOf('\n    )') : 400))) out.add(`${table}.update`)
        } else {
          out.add(`${table}.${op}`)
        }
      }
    }
  }
  return out
}

function checkedOnServer(): Set<string> {
  const sql = readFileSync(PGTAP, 'utf8')
  return new Set([...sql.matchAll(/\('(\w+)',\s*'(insert|update|delete)'\)/g)].map(m => `${m[1]}.${m[2]}`))
}

it('every direct client write is checked against the server in client_writes.test.sql', () => {
  const missing = [...clientWrites()].filter(w => !checkedOnServer().has(w)).sort()
  expect(missing).toEqual([])
})

it('client_writes.test.sql lists no write the app no longer makes', () => {
  const writes = clientWrites()
  const stale = [...checkedOnServer()].filter(w => !writes.has(w)).sort()
  expect(stale).toEqual([])
})

it('the app never writes badge rows or notifications itself (#489, #495)', () => {
  const writes = clientWrites()
  expect(writes.has('user_badges.insert')).toBe(false)
  expect(writes.has('notifications.insert')).toBe(false)
  const badgeHook = readFileSync(join(ROOT, 'hooks/useBadges.ts'), 'utf8') + readFileSync(join(ROOT, 'hooks/profile/api.ts'), 'utf8')
  for (const m of badgeHook.matchAll(/\.update\(\{([^}]*)\}/g)) {
    const cols = m[1].split(',').map(c => c.split(':')[0].trim()).filter(Boolean)
    for (const c of cols) expect(['display_order', 'display_tier']).toContain(c)
  }
})
