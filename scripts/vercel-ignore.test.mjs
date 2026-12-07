import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decide } from './vercel-ignore.mjs'

test('previews other than beta never build', () => {
  assert.equal(decide({ env: 'preview', ref: 'my-branch', previousSha: 'a', files: ['app/x.tsx'] }).build, false)
})

// Dec 6 2026: CI-only merges used up Vercel's 100 deploys a day.
test('production and beta skip a build when only tests, CI or docs changed', () => {
  for (const [env, ref] of [['production', 'main'], ['preview', 'beta']]) {
    assert.equal(decide({ env, ref, previousSha: 'abc1234', files: ['scripts/x.test.mjs', '.github/workflows/ci.yml', 'docs/a.md'] }).build, false)
    assert.equal(decide({ env, ref, previousSha: 'abc1234', files: ['components/A.tsx'] }).build, true)
  }
})

test("builds whenever it can't tell", () => {
  assert.equal(decide({ env: 'production', ref: 'main', previousSha: null, files: null }).build, true)
  assert.equal(decide({ env: 'production', ref: 'main', previousSha: 'abc', files: null }).build, true)
  assert.equal(decide({ env: 'production', ref: 'main', previousSha: 'abc', files: [] }).build, true)
})
