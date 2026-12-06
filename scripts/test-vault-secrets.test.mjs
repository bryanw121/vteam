// A pgTAP test that needs a Vault secret a migration creates must create it itself: CI's test
// database is a schema-only copy of beta, so Vault rows aren't there unless this PR's own migration
// just ran. On Dec 6 2026 push_webhooks.test.sql passed on #547 (its migration ran fresh in the
// round-trip) and failed on every PR once #547 merged. This reads every migration's literal
// create_secret(..., '<name>') and every function that reads one, and fails on a test that uses
// either without calling vault.create_secret for that name.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const MIGRATIONS = 'supabase/migrations'
const TESTS = 'supabase/tests'

/** Pure: secret names a migration creates with a literal name, and the functions that read them. */
export function migrationSecrets(sql) {
  const code = sql.replace(/--.*$/gm, '')
  const names = [...code.matchAll(/vault\.create_secret\([^;]*?,\s*'([a-z_]+)'\s*(?:,[^)]*)?\)/gi)].map(m => m[1])
  const readers = []
  for (const name of names) {
    for (const m of code.matchAll(/create\s+or\s+replace\s+function\s+(?:public\.)?([a-z_]+)\s*\(([\s\S]*?)\$\$([\s\S]*?)\$\$/gi)) {
      if (m[3].includes(`'${name}'`)) readers.push({ name, fn: m[1] })
    }
  }
  return { names, readers }
}

/** Pure: the secrets a test relies on but doesn't create. */
export function missingSecrets(testSql, names, readers) {
  const used = new Set(names.filter(n => testSql.includes(`'${n}'`) || testSql.includes(`${n}(`)))
  for (const r of readers) if (testSql.includes(`${r.fn}(`)) used.add(r.name)
  return [...used].filter(n => !new RegExp(`create_secret\\([^;]*'${n}'`).test(testSql))
}

test('reads secret names and their reader functions from a migration', () => {
  const sql = `perform vault.create_secret(replace(x, '-', ''), 'push_webhook_secret', 'note');
create or replace function public.push_webhook_secret() returns text language sql as $$ select decrypted_secret from vault.decrypted_secrets where name = 'push_webhook_secret' $$;`
  const { names, readers } = migrationSecrets(sql)
  assert.deepEqual(names, ['push_webhook_secret'])
  assert.deepEqual(readers, [{ name: 'push_webhook_secret', fn: 'push_webhook_secret' }])
  assert.deepEqual(missingSecrets('select public.push_webhook_secret();', names, readers), ['push_webhook_secret'])
  assert.deepEqual(missingSecrets("perform vault.create_secret('x', 'push_webhook_secret'); select public.push_webhook_secret();", names, readers), [])
})

test('every pgTAP test creates the Vault secrets it needs', () => {
  const names = new Set()
  const readers = []
  for (const f of readdirSync(MIGRATIONS).filter(n => n.endsWith('.sql') && !n.endsWith('.down.sql'))) {
    const r = migrationSecrets(readFileSync(`${MIGRATIONS}/${f}`, 'utf8'))
    r.names.forEach(n => names.add(n))
    readers.push(...r.readers)
  }
  const problems = []
  for (const f of readdirSync(TESTS).filter(n => n.endsWith('.test.sql'))) {
    const missing = missingSecrets(readFileSync(`${TESTS}/${f}`, 'utf8'), [...names], readers)
    if (missing.length) problems.push(`${f}: create ${missing.join(', ')} in the test (vault.create_secret)`)
  }
  assert.deepEqual(problems, [])
})
