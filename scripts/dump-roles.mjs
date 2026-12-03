// Roles a schema dump grants to but doesn't create (Dec 2 2026, #466). `supabase db dump` writes
// GRANTs and default privileges for every role, but roles are cluster-wide and not in the dump, so
// loading beta's dump into CI's throwaway database failed on "role export_reader does not exist".
// CI runs this before loading the dump: it prints CREATE ROLE ... NOLOGIN for each role named.
//
//   node scripts/dump-roles.mjs /tmp/beta_schema.sql | psql "$LOCAL_DB_URL"
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** Role names after TO / FROM / FOR ROLE in GRANT, REVOKE and ALTER DEFAULT PRIVILEGES lines. */
export function dumpRoles(sql) {
  const roles = new Set()
  for (const line of sql.split('\n')) {
    if (!/^\s*(GRANT|REVOKE|ALTER DEFAULT PRIVILEGES)\b/i.test(line)) continue
    for (const m of line.matchAll(/\b(?:TO|FROM|FOR ROLE)\s+((?:"[^"]+"|[a-z_][a-z0-9_$]*)(?:\s*,\s*(?:"[^"]+"|[a-z_][a-z0-9_$]*))*)/gi)) {
      for (const r of m[1].split(',')) {
        const name = r.trim().replace(/^"|"$/g, '')
        if (name && !/^public$/i.test(name)) roles.add(name)
      }
    }
  }
  return [...roles].sort()
}

/** SQL that creates each role only if it is missing. */
export function createRolesSql(roles) {
  return roles.map(r => {
    const lit = `'${r.replace(/'/g, "''")}'`
    const ident = `"${r.replace(/"/g, '""')}"`
    return `do $$ begin if not exists (select 1 from pg_roles where rolname = ${lit}) then create role ${ident} nologin; end if; end $$;`
  }).join('\n')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2]
  if (!file) { console.error('usage: node scripts/dump-roles.mjs <dump.sql>'); process.exit(2) }
  console.log(createRolesSql(dumpRoles(readFileSync(file, 'utf8'))))
}
