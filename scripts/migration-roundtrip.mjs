#!/usr/bin/env node
/**
 * Migration up -> down -> up round-trip check (#150).
 *
 * For each new migration added in a PR (relative to `base`), applies:
 *   1. baseline fingerprint B
 *   2. up SQL -> fingerprint A
 *   3. .down.sql -> fingerprint must equal B
 *   4. up SQL again -> fingerprint must equal A
 *
 * The local database is a copy of beta, and a PR's migration is tested on beta first (CLAUDE.md
 * "Schema migrations"), so it is usually already there: each PR migration's .down.sql runs first,
 * newest first, to get back to the schema before the PR (an error there means it wasn't applied;
 * psql -c runs it as one transaction, so a failed down changes nothing). Before Dec 2 2026 the
 * first `up` failed with "already exists" on every PR that followed the rules.
 *
 * Usage: node scripts/migration-roundtrip.mjs --db-url <url> [--base origin/main]
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { diffFingerprints, formatFingerprintDiff } from './lib/fingerprintDiff.mjs'

export function downFileFor(file) {
  return file.replace(/\.sql$/, '.down.sql')
}

export function listAddedMigrations(base = 'origin/main') {
  const out = execFileSync(
    'git',
    ['diff', '--name-only', '--diff-filter=A', `${base}...HEAD`, '--', 'supabase/migrations/'],
    { encoding: 'utf8' },
  )
  return out
    .split('\n')
    .map(s => s.trim())
    .filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql') && existsSync(f))
    .sort()
}

/**
 * Pure runner: verifies up -> down -> up for an ordered list of `{ name, upSql, downSql }`.
 * `execSql(sql)` applies SQL; `fingerprint()` returns `{ [key]: md5 }`.
 */
export async function runRoundTrip(migrations, { execSql, fingerprint }) {
  const failures = []
  // Back to before the PR when beta (this database's source) already has its migrations.
  for (const m of [...migrations].reverse()) {
    if (!m.downSql) continue
    try { await execSql(m.downSql) } catch { /* not applied here */ }
  }
  let baseline = await fingerprint()

  for (const m of migrations) {
    if (!m.downSql) {
      failures.push({ migration: m.name, step: 'down', message: 'missing .down.sql file', diffs: [] })
      continue
    }

    await execSql(m.upSql)
    const afterUp1 = await fingerprint()

    await execSql(m.downSql)
    const afterDown = await fingerprint()
    const downDiffs = diffFingerprints(baseline, afterDown, {
      leftLabel: 'baseline',
      rightLabel: 'after-down',
    })
    if (downDiffs.length > 0) {
      failures.push({
        migration: m.name,
        step: 'down',
        message: `${m.name}: after .down.sql, schema differs from baseline:\n${formatFingerprintDiff(downDiffs)}`,
        diffs: downDiffs,
      })
      continue
    }

    await execSql(m.upSql)
    const afterUp2 = await fingerprint()
    const upDiffs = diffFingerprints(afterUp1, afterUp2, {
      leftLabel: 'after-up-1',
      rightLabel: 'after-up-2',
    })
    if (upDiffs.length > 0) {
      failures.push({
        migration: m.name,
        step: 'up-2',
        message: `${m.name}: second up differs from first up:\n${formatFingerprintDiff(upDiffs)}`,
        diffs: upDiffs,
      })
      continue
    }

    // Advance baseline for the next migration in the PR.
    baseline = afterUp2
  }

  return { ok: failures.length === 0, checked: migrations.length, failures }
}

function psqlExec(dbUrl, sql) {
  execFileSync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql], { stdio: ['ignore', 'inherit', 'pipe'] })
}

function psqlQuery(dbUrl, sql) {
  return execFileSync(
    'psql',
    [dbUrl, '-v', 'ON_ERROR_STOP=1', '-t', '-A', '-c', sql],
    { encoding: 'utf8' },
  ).trim()
}

function psqlFingerprint(dbUrl) {
  // The uncached computation when it exists (#596): the cached copy could hide a step's change.
  const fn = psqlQuery(dbUrl, "select coalesce(to_regprocedure('public.schema_fingerprint_uncached()')::text, 'schema_fingerprint()');")
  return JSON.parse(psqlQuery(dbUrl, `select public.${fn.replace(/^public\./, '')}::text;`))
}

function psqlFunctionSnapshot(dbUrl) {
  const raw = psqlQuery(
    dbUrl,
    `select coalesce(jsonb_object_agg(
      'function:' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
      jsonb_build_object(
        'def', pg_get_functiondef(p.oid),
        'acl', coalesce((select string_agg(a::text, ',' order by a::text) from unnest(p.proacl) a), '')
      )
    ), '{}'::jsonb)::text
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind in ('f', 'p');`,
  )
  return JSON.parse(raw)
}

async function main() {
  const args = process.argv.slice(2)
  const dbIdx = args.indexOf('--db-url')
  const baseIdx = args.indexOf('--base')
  const dbUrl = dbIdx >= 0 ? args[dbIdx + 1] : process.env.LOCAL_DB_URL
  const base = baseIdx >= 0 ? args[baseIdx + 1] : 'origin/main'
  if (!dbUrl) {
    console.error('Usage: node scripts/migration-roundtrip.mjs --db-url <postgres-url> [--base origin/main]')
    process.exit(2)
  }

  const files = listAddedMigrations(base)
  if (files.length === 0) {
    console.log('No new migrations to round-trip.')
    return
  }

  const migrations = files.map(file => {
    const down = downFileFor(file)
    return {
      name: file,
      upSql: readFileSync(file, 'utf8'),
      downSql: existsSync(down) ? readFileSync(down, 'utf8') : null,
    }
  })

  const beforeFns = psqlFunctionSnapshot(dbUrl)

  const res = await runRoundTrip(migrations, {
    execSql: sql => psqlExec(dbUrl, sql),
    fingerprint: async () => psqlFingerprint(dbUrl),
  })

  if (!res.ok) {
    const afterFns = psqlFunctionSnapshot(dbUrl)
    for (const f of res.failures) {
      console.error(f.message)
      for (const d of f.diffs) {
        if (d.key.startsWith('function:') && d.kind === 'defined differently') {
          const b = beforeFns[d.key]
          const a = afterFns[d.key]
          if (b && a) {
            if (b.acl !== a.acl) console.error(`  ACL baseline: ${b.acl}\n  ACL after:    ${a.acl}`)
            if (b.def !== a.def) {
              console.error(`  DEF baseline:\n${b.def}\n  DEF after:\n${a.def}`)
            }
          }
        }
      }
    }
    process.exit(1)
  }
  console.log(`Migration round-trip passed for ${res.checked} migration(s).`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error(err)
    process.exit(1)
  })
}
