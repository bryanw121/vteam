import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applySql, betaPlan, dollarTag, isUpMigration } from './beta-migrations.mjs'

// Dec 6 2026: putting a PR's migration on beta was by hand, and #564 waited hours for it.
test('applies only what beta is missing, oldest first', () => {
  assert.deepEqual(betaPlan({ prFiles: ['2_b.sql', '1_a.sql'], onBeta: [], changedNow: null }), { rollback: false, apply: ['1_a.sql', '2_b.sql'], why: [] })
  assert.deepEqual(betaPlan({ prFiles: ['1_a.sql', '2_b.sql'], onBeta: ['1_a.sql'], changedNow: ['2_b.sql'] }).apply, ['2_b.sql'])
  assert.deepEqual(betaPlan({ prFiles: ['1_a.sql'], onBeta: ['1_a.sql'], changedNow: [] }).apply, [])
})

test('starts over when a file on beta changed or left the PR', () => {
  const changed = betaPlan({ prFiles: ['1_a.sql'], onBeta: ['1_a.sql'], changedNow: ['1_a.sql'] })
  assert.equal(changed.rollback, true)
  assert.deepEqual(changed.apply, ['1_a.sql'])
  const gone = betaPlan({ prFiles: ['2_b.sql'], onBeta: ['1_a.sql'], changedNow: null })
  assert.equal(gone.rollback, true)
  assert.deepEqual(gone.apply, ['2_b.sql'])
})

test('reads only up migrations', () => {
  assert.equal(isUpMigration('supabase/migrations/1_a.sql'), true)
  assert.equal(isUpMigration('supabase/migrations/1_a.down.sql'), false)
  assert.equal(isUpMigration('supabase/tests/a.test.sql'), false)
})

test('quotes the SQL with a tag that appears in neither text', () => {
  let n = 0
  const tag = dollarTag(['has $vteam_0$ inside'], () => String(n++))
  assert.equal(tag, '$vteam_1$')
  const sql = applySql(564, "x'y.sql", 'create function f() as $$ $up$ $$;', 'drop function f();')
  assert.match(sql, /^select beta_meta\.apply_pr_migration\(564, 'x''y\.sql', \$vteam_[0-9a-f]+\$create function/)
})
