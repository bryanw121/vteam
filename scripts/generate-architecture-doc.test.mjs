import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Dec 7 2026: the generated inventory linked to source line numbers, which shift on almost
// every edit, so every PR that ran `npm run docs:update` rewrote whole table rows and any two
// open PRs conflicted on this file. Links now go to the file only.
test('the generated inventory has no source line numbers', () => {
  const doc = readFileSync('docs/request-response-and-data-model.md', 'utf8')
  const start = doc.indexOf('<!-- BEGIN GENERATED: code-inventory -->')
  const end = doc.indexOf('<!-- END GENERATED: code-inventory -->')
  assert.ok(start >= 0 && end > start, 'generated markers present')
  const generated = doc.slice(start, end)
  assert.equal((generated.match(/#L\d+/g) ?? []).length, 0, 'no #L<n> anchors')
  assert.equal((generated.match(/\.(?:tsx?|sql|mjs):\d+`/g) ?? []).length, 0, 'no path:line labels')
})

test('the generator writes no line numbers', () => {
  const src = readFileSync('scripts/generate-architecture-doc.mjs', 'utf8')
  assert.doesNotMatch(src, /#L\$\{/, 'sourceLink must not append #L${line}')
})

// Dec 7 2026: a single "Inventory fingerprint" line changed with every inventory change, so any
// two PRs that each added a type or an RPC conflicted on it. --check compares the inventory itself.
test('the generated inventory has no fingerprint line', () => {
  const doc = readFileSync('docs/request-response-and-data-model.md', 'utf8')
  assert.doesNotMatch(doc, /Inventory fingerprint/)
})
