// node --test scripts/shots/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sheetFinding, sheetFitFinding } from './lib/sheets.mjs'

const desk = { width: 1280, height: 860 }
const phone = { width: 390, height: 844 }

test('a centred desktop dialog with a backdrop and Close passes', () => {
  assert.equal(sheetFinding({ name: 's', viewport: 'desktop', window: desk, box: { x: 380, y: 230, width: 520, height: 400 }, backdrop: 'rgba(30, 16, 51, 0.45)', close: 1 }), null)
})

test('a desktop sheet pinned to the bottom with no backdrop fails and says why', () => {
  const f = sheetFinding({ name: 's', viewport: 'desktop', window: desk, box: { x: 380, y: 460, width: 520, height: 400 }, backdrop: 'rgba(0, 0, 0, 0)', close: 0 })
  assert.match(f, /not centred/)
  assert.match(f, /pinned to the bottom edge/)
  assert.match(f, /no dimmed backdrop/)
  assert.match(f, /no Close button/)
})

test('a phone sheet rests on the bottom edge', () => {
  assert.equal(sheetFinding({ name: 's', viewport: 'phone', window: phone, box: { x: 0, y: 444, width: 390, height: 400 } }), null)
  assert.match(sheetFinding({ name: 's', viewport: 'phone', window: phone, box: { x: 0, y: 200, width: 390, height: 400 } }), /isn't on the bottom edge/)
})

test('a tall phone sheet stops short of the top and scrolls to its last control', () => {
  const window = { width: 360, height: 640 }
  const grabber = { x: 0, y: 40, width: 360, height: 44 }
  assert.equal(sheetFitFinding({ name: 's', window, box: { x: 0, y: 32, width: 360, height: 608 }, grabber, last: { x: 24, y: 570, width: 312, height: 48 } }), null)
  // Dec 21 2026: the poll with five choices.
  const cut = sheetFitFinding({ name: 's', window, box: { x: 0, y: -113, width: 360, height: 753 }, grabber: { ...grabber, y: -113 }, last: null })
  assert.match(cut, /top is off the screen/)
  assert.match(cut, /can't be reached/)
  assert.match(sheetFitFinding({ name: 's', window, box: { x: 0, y: 32, width: 360, height: 608 }, grabber, last: { x: 24, y: 700, width: 312, height: 48 } }), /last control/)
  assert.match(sheetFitFinding({ name: 's', window, box: { x: 0, y: 2, width: 360, height: 638 }, grabber, last: null }), /no page shows above/)
})
