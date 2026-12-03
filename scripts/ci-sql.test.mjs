// SQL passed inline to psql in a workflow (`psql ... -c "<sql>"`) is SQL, not shell: a `#`
// comment line inside it is a syntax error that only shows when the job runs (Dec 2 2026, #468
// broke the pgTAP job on main this way). Comments there must use `--`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Lines starting with `#` inside a multi-line `psql ... -c "` block. */
export function shellCommentsInSql(yaml) {
  const out = []
  const lines = yaml.split('\n')
  let inSql = false
  lines.forEach((line, i) => {
    if (!inSql && /\bpsql\b.*\s-c\s+"\s*$/.test(line)) { inSql = true; return }
    if (inSql) {
      if (/^\s*"\s*$/.test(line)) { inSql = false; return }
      if (/^\s*#/.test(line)) out.push(i + 1)
    }
  })
  return out
}

test('finds a # comment inside inline psql SQL', () => {
  const y = 'run: |\n  psql "$X" -c "\n    select 1;\n    # oops\n  "\n  # fine here\n'
  assert.deepEqual(shellCommentsInSql(y), [4])
})

test('guard: no workflow has a # comment inside inline psql SQL', () => {
  const dir = '.github/workflows'
  const bad = readdirSync(dir).filter(f => f.endsWith('.yml'))
    .flatMap(f => shellCommentsInSql(readFileSync(join(dir, f), 'utf8')).map(n => `${f}:${n}`))
  assert.deepEqual(bad, [])
})
