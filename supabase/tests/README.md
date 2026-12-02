# Database scenarios (pgTAP)

Every rule the database enforces has a scenario here: a short story ("pays, leaves 3 days
out, gets a credit, the host refunds in Squarespace too") run against the real functions.
CI's **Database logic tests (pgTAP)** job runs them all on every PR against a copy of beta's
schema plus the PR's migrations. It is a required check.

**When a bug or a case comes up, add it as a scenario first** (it fails), then fix it. A
migration that creates or changes a function must come with a changed `*.test.sql` in the same
PR (`scripts/migration-safety.mjs`), or say why not with `-- no-test: <why>`.

## Adding one

Pick the file for the area (`payment_sync.test.sql`, `payment_refund_sync.test.sql`,
`points_spend.test.sql`, ...) or add `<area>.test.sql`, and raise its `plan(n)`.

```sql
do $$
declare
  v_host uuid := tests.create_user('host');
  v_amy  uuid := tests.create_user('amy');
  v_store uuid;
  g uuid;
begin
  insert into public.payment_stores (owner_id, name) values (v_host, 'Store') returning id into v_store;
  g := tests.paid_game(v_host, v_store, now() + interval '3 days');   -- $12 open play, 3 days out
  perform tests.join_and_pay(g, v_amy, 'order-1');                     -- joins, pays on Squarespace
  perform tests.as_user(v_amy);
  perform public.leave_paid_game(g, 'credit');                         -- leaves for a credit
  reset role;
  perform tests.refund_in_squarespace(v_store, 'order-1');             -- host also refunds the money
  perform set_config('t.amy_credit', tests.credits(v_amy, v_store)::text, true);
end;
$$;
select is(current_setting('t.amy_credit'), '0', 'money back after a credit takes the credit back');
```

Helpers (`_helpers.sql`): `create_user`, `create_event`, `as_user` (then `reset role`),
`paid_game`, `join_and_pay`, `refund_in_squarespace`, `credits`, `roster_status`. Add one when
two scenarios need the same setup.

Results come out of the `do` block through `set_config('t.x', ..., true)` and are checked with
`is` / `ok` / `matches` after it; everything rolls back at the end.
