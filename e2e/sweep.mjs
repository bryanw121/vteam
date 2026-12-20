/**
 * Delete leftover e2e events.
 *
 * The events suite creates `[e2e] ...` events in beforeAll and deletes them in
 * afterAll, but a crashed or cancelled run skips afterAll. CI runs this as a
 * final `if: always()` step; run it locally with `npm run e2e:sweep`.
 *
 * Signs in as the e2e account (E2E_USERNAME / E2E_PASSWORD) and deletes events
 * THAT ACCOUNT hosts that belong to this run's events shard (EVENTS_SHARD_PREFIXES,
 * tag from E2E_RUN_TAG) or are stale e2e fixtures (title starts with "[e2e" and
 * older than STALE_HOURS). Other in-flight runs' fixtures are left alone, so
 * parallel CI runs can't sweep each other. RLS means it cannot touch anyone
 * else's events. Without E2E_RUN_TAG (local) it removes every "[e2e" event.
 * Keep the tag shape in sync with e2e/env.ts. Exits non-zero on failure.
 *
 * Plain Node (no TypeScript) so it runs on Node 20 in CI without a loader.
 */
import { usernameSignIn } from './usernameSignIn.mjs'

try {
  // Node >= 20.12. Does not override variables already set (CI sets them).
  process.loadEnvFile('.env')
} catch {
  // No .env file: rely on the process environment.
}

const RUN_TAG = process.env.E2E_RUN_TAG
const STALE_HOURS = 3
/**
 * The prefixes the events shard's specs title their games with. Only that shard: the others of
 * the same run may still be using theirs. __tests__/e2eFixtures.test.ts keeps this list complete.
 */
const EVENTS_SHARD_PREFIXES = ['e2e', 'e2e-ns', 'e2e-wx', 'e2e-bring']

function required(name) {
  const value = process.env[name]
  if (!value) {
    console.error(`e2e:sweep: missing ${name} (set it in .env or the environment; see .env.example)`)
    process.exit(1)
  }
  return value
}

const url = required('EXPO_PUBLIC_SUPABASE_URL')
const anonKey = required('EXPO_PUBLIC_SUPABASE_ANON_KEY')
const username = required('E2E_USERNAME')
const password = required('E2E_PASSWORD')

async function main() {
  const { supabase, userId } = await usernameSignIn({ url, anonKey, username, password })

  try {
    let removed = 0
    const sweep = async (label, build) => {
      const { data, error } = await build(supabase.from('events').delete().eq('created_by', userId)).select('id')
      if (error) throw new Error(`delete (${label}) failed: ${error.message}`)
      removed += data?.length ?? 0
    }
    if (RUN_TAG) {
      for (const prefix of EVENTS_SHARD_PREFIXES) await sweep(prefix, q => q.like('title', `[${prefix} ${RUN_TAG}]%`))
      const staleBefore = new Date(Date.now() - STALE_HOURS * 3600_000).toISOString()
      await sweep('stale', q => q.like('title', '[e2e%').lt('created_at', staleBefore))
    } else {
      await sweep('all', q => q.like('title', '[e2e%'))
    }
    console.log(`e2e:sweep: removed ${removed} leftover e2e event(s)`)
  } finally {
    await supabase.auth.signOut({ scope: 'local' })
  }
}

main().catch((e) => {
  const message = `e2e:sweep: ${e instanceof Error ? e.message : e}`
  // The CI step never fails the job, so say it where the run's page shows it: from Oct 28 to
  // Dec 19 2026 every sweep failed to sign in and nobody saw.
  console.error(process.env.GITHUB_ACTIONS ? `::warning title=Leftover e2e games not deleted::${message}` : message)
  process.exit(1)
})
