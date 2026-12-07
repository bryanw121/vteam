import { readFileSync, readdirSync } from 'fs'
import { join, resolve } from 'path'

// Dec 5 2026 (CI cost review before going private, #558): every workflow that runs on pull requests
// cancels the older run of the same PR when it gets a newer push, so a fix-up push never pays for
// a run that would be thrown away. The macOS jobs cost about 10x a Linux minute once private.
// Keep it that way for new workflows too.
const DIR = resolve(__dirname, '..', '.github', 'workflows')

/** Workflows that must not cancel, with why. */
const SERIALIZED: Record<string, string> = {
  // Shares the beta database with CI's e2e shards: runs queue one at a time instead of
  // cancelling, so a cancelled run never leaves beta's test data half-written.
  'integration.yml': 'queues on the shared beta database',
  // Runs a PR's SQL on beta: cancelling one mid-apply, or a close's rollback, would leave beta half-changed.
  'beta-migrations.yml': 'applies and rolls back SQL on beta; must finish',
  // One repo-wide queue (a few API reads); each run checks every open PR, so none is wasted.
  'pr-conflicts.yml': 'repo-wide, seconds long, checks every open PR',
}

/** The workflow's top-level block for `key`, as text. */
function topLevel(text: string, key: string): string {
  const m = text.match(new RegExp(`^${key}:[^\\n]*\\n((?:[ \\t]+[^\\n]*\\n|\\s*\\n)*)`, 'm'))
  return m ? m[0] : ''
}

const prWorkflows = readdirSync(DIR)
  .filter(f => /\.ya?ml$/.test(f))
  .map(f => ({ f, y: readFileSync(join(DIR, f), 'utf8') }))
  .filter(({ y }) => /^\s+pull_request(_target)?\s*:/m.test(topLevel(y, 'on')))

it('finds the pull-request workflows', () => {
  expect(prWorkflows.map(w => w.f)).toEqual(expect.arrayContaining(['ci.yml', 'ios-app.yml']))
})

it('every pull-request workflow cancels the older run of the same PR', () => {
  const bad = prWorkflows
    .filter(({ f }) => !SERIALIZED[f])
    .filter(({ y }) => {
      const conc = topLevel(y, 'concurrency')
      const perPr = /pull_request\.number|github\.ref|github\.head_ref/.test(conc)
      const cancels = /cancel-in-progress:\s*(true|\$\{\{[^}]*pull_request[^}]*\}\})/.test(conc)
      return !(perPr && cancels)
    })
    .map(({ f }) => f)
  expect(bad).toEqual([])
})

it('the serialized list only names pull-request workflows that exist', () => {
  for (const f of Object.keys(SERIALIZED)) expect(prWorkflows.map(w => w.f)).toContain(f)
})
