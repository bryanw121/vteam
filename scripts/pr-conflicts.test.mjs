import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MARKER, commentBody, shouldComment } from './pr-conflicts.mjs'

const pr = (mergeable, sha = 'abc123') => ({ mergeable, head: { sha } })

// Dec 6 2026: #589 opened with a conflict and silently got no CI.
test('comments on a conflicting PR once per head', () => {
  assert.equal(shouldComment(pr(false), []), true)
  assert.equal(shouldComment(pr(false), [{ body: commentBody(pr(false)) }]), false)
  assert.equal(shouldComment(pr(false, 'def456'), [{ body: commentBody(pr(false)) }]), true)
})

test('never on a PR that merges, or that GitHub is still working out', () => {
  assert.equal(shouldComment(pr(true), []), false)
  assert.equal(shouldComment(pr(null), []), false)
  assert.ok(commentBody(pr(false)).startsWith(MARKER))
})
