import { test } from 'node:test'
import assert from 'node:assert/strict'
import { needsE2E, needsWebBuild } from './change-paths.mjs'

// Dec 6 2026: CI/test-only PRs ran the full e2e suite on beta and nearly used up its disk IO.
test('test, CI and docs changes skip e2e and the web build', () => {
  const files = ['scripts/isolate-pr-schema.mjs'.replace('.mjs', '.test.mjs'), 'supabase/tests/x.test.sql', 'docs/a.md', 'CLAUDE.md', '.github/workflows/beta-site.yml', 'e2e/android/flows/a.yaml', 'scripts/shots/a11y.mjs']
  assert.equal(needsE2E(files), false)
  assert.equal(needsWebBuild(files), false)
})

test('app code needs both', () => {
  for (const f of ['components/Button.tsx', 'app/(app)/host.tsx', 'package.json', 'public/sw.js', 'vercel.json']) {
    assert.equal(needsE2E([f]), true, f)
    assert.equal(needsWebBuild([f]), true, f)
  }
})

test('a migration or an e2e spec runs e2e but builds no new site', () => {
  for (const f of ['supabase/migrations/20261206_x.sql', 'e2e/events.spec.ts', '.github/workflows/ci.yml']) {
    assert.equal(needsE2E([f]), true, f)
    assert.equal(needsWebBuild([f]), false, f)
  }
})

test('an unknown or empty list runs everything', () => {
  assert.equal(needsE2E([]), true)
  assert.equal(needsWebBuild(undefined), true)
  assert.equal(needsE2E(['some/new/folder/thing.ts']), true)
})
