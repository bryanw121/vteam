import { test } from 'node:test'
import assert from 'node:assert/strict'
import { closeFinding, remountFinding } from './lib/keepMounted.mjs'

test('a screen that keeps its elements passes; one rebuilt fails with the fix named', () => {
  assert.equal(remountFinding('close sheet', 130, 126), null)
  assert.match(remountFinding('close sheet', 132, 2), /rebuilt \(2 of 132.*setTabAddress/)
  assert.match(remountFinding('x', 0, 0), /nothing to measure/)
})

test('a sheet that slides away whole passes; one that empties first fails', () => {
  assert.equal(closeFinding('session', 450, [450, 450, 450, null]), null)
  assert.match(closeFinding('session', 450, [450, 72, 72, null]), /shrank from 450 to 72/)
})
