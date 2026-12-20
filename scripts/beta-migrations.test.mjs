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

// Dec 12 2026: closing #677 (a duplicate of #676) ran its .down.sql on beta and dropped #676's
// functions, column and cron job, which share their names. A rollback now checks first.
test('a closing PR whose down drops another migration\'s objects is not rolled back by script', async () => {
  const { rollbackConflicts, droppedObjects, createdObjects } = await import('./beta-migrations.mjs')
  const down677 = `do $$ begin perform cron.unschedule(jobid) from cron.job where jobname = 'poll-closed'; end $$;
drop function if exists public.notify_closed_polls();
drop function if exists public.link_poll_event(uuid, uuid, uuid, boolean);
alter table public.club_polls drop column if exists closed_notified_at;`
  const up676 = `alter table public.club_polls add column if not exists closed_notified_at timestamptz;
create or replace function public.link_poll_event(p_post_id uuid, p_event_id uuid, p_option_id uuid, p_notify_voters boolean default true)
returns integer language plpgsql as $f$ begin return 0; end $f$;
create or replace function public.notify_closed_polls() returns integer language sql as $f$ select 0 $f$;
select cron.schedule('poll-closed', '*/10 * * * *', 'select 1');`
  assert.ok(droppedObjects(down677).has('function:link_poll_event(uuid,uuid,uuid,boolean)'))
  assert.ok(createdObjects(up676).has('column:club_polls.closed_notified_at'))
  assert.deepEqual(rollbackConflicts([down677], [up676]), [
    'column:club_polls.closed_notified_at', 'cron:poll-closed', 'function:link_poll_event(uuid,uuid,uuid,boolean)', 'function:notify_closed_polls()',
  ])
  // Its own objects only: rolled back as before. Another overload of the same name is not a conflict.
  assert.deepEqual(rollbackConflicts([down677], ['create function public.link_poll_event(p_post_id uuid, p_event_id uuid) returns void language sql as $f$ select $f$;']), [])
})

// Dec 20 2026 (#765): a migration that only moves a pg_cron schedule changes no fingerprinted
// object, so beta_meta.apply_pr_migration refused it ("changed no schema objects"). Marked
// `-- schedule-only:`, it runs on beta as is; anything more under that mark is refused.
test('a schedule-only migration skips the ledger, and nothing else can', async () => {
  const { scheduleOnly } = await import('./beta-migrations.mjs')
  const { readFileSync } = await import('node:fs')
  const move = `-- schedule-only: moves a timer
do $$
begin
  if exists (select 1 from cron.job where jobname = 'x') then
    perform cron.unschedule('x');
  end if;
  perform cron.schedule('x', '25 */2 * * *', 'select public.ingest_schelagg_programs()');
end
$$;
select public.note_migration('1_x.sql');`
  assert.equal(scheduleOnly(move), true)
  assert.equal(scheduleOnly(move.replace('-- schedule-only: moves a timer', '-- moves a timer')), false)
  assert.throws(() => scheduleOnly(move + '\ncreate table public.t (id int);'), /more than pg_cron/)
  assert.throws(() => scheduleOnly(move + '\nalter table public.t add column c int;'), /more than pg_cron/)
  assert.throws(() => scheduleOnly(move + '\nselect public.ingest_schelagg_programs();'), /calls public\.ingest_schelagg_programs/)
  assert.equal(scheduleOnly(readFileSync('supabase/migrations/20261220200000_skelly_imports_one_slot.sql', 'utf8')), true)
})
