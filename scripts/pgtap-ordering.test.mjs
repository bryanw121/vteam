// pgTAP tests compare strings built with string_agg, so their order must be fixed. Inside an
// aggregate, `order by 1` sorts by the constant 1, not the first column: the order is whatever the
// rows came in, and the test passes or fails by luck (Dec 6 2026: event_discussion.test.sql passed
// on #589 and then failed on #564 with the same names in another order). Order by the value itself.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

/** Pure: lines that order by a bare number. */
export function ordinalOrderBys(sql) {
  return sql.split('\n').map((line, i) => ({ line: i + 1, text: line.replace(/--.*$/, '') }))
    .filter(l => /\border\s+by\s+\d+\b/i.test(l.text))
}

test('finds an ordinal order by', () => {
  assert.equal(ordinalOrderBys("select string_agg(x, ',' order by 1) from t;").length, 1)
  assert.equal(ordinalOrderBys("select string_agg(x, ',' order by x) from t; -- order by 1").length, 0)
})

test('no pgTAP test orders by a column number', () => {
  const dir = 'supabase/tests'
  const found = readdirSync(dir).filter(f => f.endsWith('.sql'))
    .flatMap(f => ordinalOrderBys(readFileSync(`${dir}/${f}`, 'utf8')).map(l => `${f}:${l.line}: ${l.text.trim()}`))
  assert.deepEqual(found, [])
})
