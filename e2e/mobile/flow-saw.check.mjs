// node --test e2e/mobile/flow-saw.check.mjs (CI's unit job). #723: what a failed iPhone flow was reading.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { driverReads, lastTree } from './flow-saw.mjs'

const at = (t, msg) => `2026-12-18 ${t}.123 Df maestro-driver-iosUITests-Runner[99:1a] ${msg}`

test('a flow stuck reading the Home Screen shows as one line with its span', () => {
  const look = t => [at(t, 'Detected running apps: ["com.vteamvolleyball.app"]'), at(t, 'No foreground app found returning springboard app hierarchy')]
  const log = [
    at('16:38:40', 'Detected running apps: ["com.vteamvolleyball.app"]'),
    at('16:38:40', "[Start] View hierarchy snapshot for <XCUIApplication: 0x1038 identifier='com.vteamvolleyball.app'>"),
    at('16:38:41', 'Fetch status bar hierarchy - duration 0.2'),
    ...look('16:39:05'), ...look('16:39:30'), ...look('16:41:21'),
  ].join('\n')
  assert.deepEqual(driverReads(log), [
    '- 16:38:40 to 16:41:21 (4 times): Detected running apps: ["com.vteamvolleyball.app"]',
    "- 16:38:40: [Start] View hierarchy snapshot for <XCUIApplication: 0x… identifier='com.vteamvolleyball.app'>",
    '- 16:39:05 to 16:41:21 (3 times): No foreground app found returning springboard app hierarchy',
  ])
  assert.deepEqual(driverReads(''), [])
})

test('the newest saved screen is the one described', () => {
  assert.equal(lastTree([
    { path: 'out/02/screen-hierarchy/step-1.json', mtime: 1 },
    { path: 'out/02/screen-hierarchy/step-2.json', mtime: 5 },
    { path: 'out/02/commands.json', mtime: 9 },
  ]), 'out/02/screen-hierarchy/step-2.json')
  assert.equal(lastTree([{ path: 'out/02/commands.json', mtime: 9 }]), null)
})
