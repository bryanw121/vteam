import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

// Dec 6 2026: pr-conflicts.yml used pull_request_target, which GitHub refuses on public repositories
// by default, so every run was a startup failure and no PR was ever told. It also runs with write
// access next to PR code, so we don't use it at all.
const DIR = join(__dirname, '..', '.github', 'workflows')

it('no workflow is triggered by pull_request_target', () => {
  const bad = readdirSync(DIR)
    .filter(f => /\.ya?ml$/.test(f))
    .filter(f => /^\s*pull_request_target\s*:/m.test(readFileSync(join(DIR, f), 'utf8')))
  expect(bad).toEqual([])
})
