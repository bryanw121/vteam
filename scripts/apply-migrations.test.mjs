// Guards the merge-time migration step (Dec 6 2026: #569 merged and nobody applied it to live).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { migrationPlan } from './apply-migrations.mjs'

test('applies only what live has not recorded, oldest first', () => {
  const plan = migrationPlan({ files: ['20260101_a.sql', '20260102_b.sql', '20260103_c.sql'], liveApplied: ['20260101_a.sql'] })
  assert.deepEqual(plan.toApply, ['20260102_b.sql', '20260103_c.sql'])
})

test('nothing to do when live has everything', () => {
  assert.deepEqual(migrationPlan({ files: ['20260101_a.sql'], liveApplied: ['20260101_a.sql', 'older.sql'] }).toApply, [])
})

test('completes a ledger PR only when all its files are merged and on live', () => {
  const pending = [
    { pr: 569, migration: '20260102_b.sql' },
    { pr: 569, migration: '20260102_b.sql' },
    { pr: 600, migration: '20260109_open_pr.sql' }, // still open: not in the tree
    { pr: 601, migration: '20260102_b.sql' }, { pr: 601, migration: '20260110_x.sql' }, // half merged
  ]
  const plan = migrationPlan({ files: ['20260101_a.sql', '20260102_b.sql'], liveApplied: ['20260101_a.sql'], pending })
  assert.deepEqual(plan.toComplete, [569])
})

test('the workflow runs on merges that touch migrations, in the production environment, one at a time', () => {
  const wf = readFileSync('.github/workflows/apply-migrations.yml', 'utf8')
  assert.match(wf, /branches: \[main\]/)
  assert.match(wf, /supabase\/migrations\/\*\*/)
  assert.match(wf, /environment: production/)
  assert.match(wf, /SUPABASE_ACCESS_TOKEN: \$\{\{ secrets\.SUPABASE_ACCESS_TOKEN \}\}/)
  assert.match(wf, /cancel-in-progress: false/)
  assert.match(wf, /node scripts\/apply-migrations\.mjs/)
})
