// node --test e2e/mobile/flow-saw.check.mjs (CI's unit job). #723: what a failed iPhone flow was reading.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { driverReads, lastTap, lastTree, stepLines, under } from './flow-saw.mjs'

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

// The driver's and Maestro's words are copied from Maestro 2.14.0 (TouchRouteHandler.swift,
// SwipeRouteHandler.swift, Maestro.class): a filter written from a guess showed no tap at all.
test('taps and swipes are in what the driver did', () => {
  const log = [
    at('20:05:50', 'Detected running apps: ["com.vteamvolleyball.app"]'),
    at('20:05:51', 'Tapping 49.0, 795.0'),
    at('20:05:51', 'Tapping took 0.21'),
    at('20:05:52', 'Error tapping: timed out'),
    at('20:05:53', 'Tapping at coordinates: (201.0, 480.0)'),
    at('20:05:54', 'Swipe (v1) from (196.0, 600.0) to (196.0, 200.0) with 0.4 duration'),
    at('20:05:55', 'Swipe (v2) from (196.0, 600.0) to (196.0, 200.0) with 0.4 duration'),
  ].join('\n')
  assert.equal(driverReads(log).length, 7)
})

const SCREEN = JSON.stringify({ attributes: { bounds: '[0,0][393,852]' }, children: [
  { attributes: { 'resource-id': 'events-collapsing-frame', bounds: '[0,0][393,852]' } },
  { attributes: { 'resource-id': 'tab-events', accessibilityText: 'Events', bounds: '[10,770][100,820]' } },
  { attributes: { 'resource-id': 'tab-profile', bounds: '[290,770][380,820]' } },
] })

test('the last tap names what it landed on', () => {
  const log = [at('20:04:00', 'Tapping 330.0, 795.0'), at('20:05:51', 'Tapping 49.0, 795.0'), at('20:05:51', 'Tapping took 0.21')].join('\n')
  const [tapped, all] = lastTap(log, SCREEN).split('\n')
  assert.equal(tapped, '- 20:05:51 at 49.0, 795.0: tab-events (on the screen above)')
  // What else is there: a bar over a button takes the tap without being the smallest.
  assert.match(all, /^- All there: tab-events \(y [\d.]+ to [\d.]+\), /)
  assert.equal(lastTap(at('20:05:51', 'Detected running apps: []'), SCREEN), null)
  assert.match(lastTap(log, ''), /nothing with a name/)
  assert.equal(under(SCREEN, 200, 400), 'events-collapsing-frame')
})

test('the steps keep where Maestro tapped and whether the screen changed', () => {
  const said = [
    '20:05:49.895 [ INFO] maestro.cli.runner.CliConsoleListener.onCommandStart: Tap on id: tab-events RUNNING',
    '20:05:50.100 [ INFO] maestro.Maestro.tap: Tapping on element: UiElement(tab-events)',
    '20:05:50.200 [ INFO] maestro.Maestro.performTap: Tapping at (49, 795) using strategy A',
    '20:06:09.900 [ INFO] maestro.Maestro.performTap: Nothing changed in the UI.',
    '20:06:09.950 [ INFO] maestro.Maestro.performTap: Something has changed in the UI judging by view hierarchy. Proceed.',
    '20:06:10.000 [ INFO] maestro.Maestro.swipe: Swiping UP',
    '20:06:10.000 [ERROR] maestro.orchestra.Orchestra.retryCommand: Attempt 1 failed for retry command',
  ]
  assert.deepEqual(stepLines([...said, '20:06:10.001 [DEBUG] okhttp: 200 OK'].join('\n')), said)
})
