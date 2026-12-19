// node --test e2e/mobile/outcome.check.mjs (CI's unit job; not *.test.mjs, which Playwright would pick up). #424: the real failed nights
// of Nov 23–28 classify the way they should, and the pull distances match the app's gesture.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FEED_READ_RE, MIN_TOUCH_MOVES, PULL, PULL_TRAVEL_CSS, classifyMobileRun, countFeedReads, isEnvironmentMessage, summaryMarkdown, swipePoints } from './outcome.mjs'

test('the pull constants are the app\'s (lib/pullGesture.ts)', () => {
  const src = readFileSync(new URL('../../lib/pullGesture.ts', import.meta.url), 'utf8')
  assert.equal(Number(/PULL_TRIGGER = (\d+)/.exec(src)[1]), PULL.trigger)
  assert.equal(Number(/PULL_RESISTANCE = ([\d.]+)/.exec(src)[1]), PULL.resistance)
})

test('the long pull clears the trigger and the short one stays well under it', () => {
  assert.ok(PULL_TRAVEL_CSS.long * PULL.resistance >= PULL.trigger * 2)
  assert.ok(PULL_TRAVEL_CSS.short * PULL.resistance <= PULL.trigger / 2)
})

test('swipes are measured in CSS pixels and stay on the screen', () => {
  // Pixel 6 in the emulator: 2400 device px tall, 2.625 device px per CSS px.
  assert.deepEqual(swipePoints(2400, 0.35, 56, 2.625), { from: 840, to: 987 })
  // iPhone in points: a long pull from 30% stays on a 852-point screen.
  const ios = swipePoints(852, 0.3, PULL_TRAVEL_CSS.long, 1)
  assert.ok(ios.to < 852 && ios.to - ios.from === PULL_TRAVEL_CSS.long)
  assert.equal(swipePoints(800, 0.5, 1000, 1).to, 798)
})

test('only the feed reads count, not every REST call', () => {
  const names = [
    'http://x.supabase.co/rest/v1/rpc/get_feed_span',
    'http://x.supabase.co/rest/v1/events?select=id&event_date=gte.2026',
    'http://x.supabase.co/rest/v1/ad_banners?select=*',
    'http://x.supabase.co/rest/v1/rpc/get_event_card_attendee_previews',
    'http://x.supabase.co/rest/v1/rpc/get_feed_span_other',
    'http://x.supabase.co/rest/v1/event_tags?select=*',
    // Games kept for offline (#556) and a game page: by id, not a range of dates.
    'http://x.supabase.co/rest/v1/events?select=id%2Cevent_date&id=in.%28a%2Cb%29',
    'http://x.supabase.co/rest/v1/events?select=id%2Cevent_date&id=eq.a',
  ]
  assert.equal(countFeedReads(names), 2)
  assert.ok(FEED_READ_RE.test('/rest/v1/rpc/get_feed_span'))
  assert.ok(MIN_TOUCH_MOVES >= 2)
})

// Lines from the failed runs (job logs 141059252471, 140689521773, 138742937487, 138742937957, 138022158617, 139449336866).
const NIGHTS = {
  'Nov 28 iOS: the debugger never listed Safari': ['Error: WebDriverError: The remote debugger did not return any connected web applications after 6844ms. Make sure your web application is debuggable'],
  'Nov 24 Android: Chrome closed before the feed': ['locator.waitFor: Target page, context or browser has been closed'],
  'Nov 23 Android: no refetch after the pull': ['FAIL pull at top refetches the feed', "PASS Chrome's native pull-to-refresh did not reload the page"],
  'Nov 25 Android: refetch after a short pull': ['PASS pull at top refetches the feed', 'FAIL short pull below the threshold does not refetch'],
}

test('real failed nights classify as environment or app', () => {
  assert.equal(classifyMobileRun(NIGHTS['Nov 28 iOS: the debugger never listed Safari']), 'environment')
  assert.equal(classifyMobileRun(NIGHTS['Nov 24 Android: Chrome closed before the feed']), 'environment')
  // A check that ran and failed is the app, and is never retried away.
  assert.equal(classifyMobileRun(NIGHTS['Nov 23 Android: no refetch after the pull']), 'app')
  assert.equal(classifyMobileRun(NIGHTS['Nov 25 Android: refetch after a short pull']), 'app')
})

test('a swipe that never arrived is the environment; a FAIL always wins', () => {
  assert.equal(classifyMobileRun(['PASS pull at top refetches the feed', 'environment: swipe never reached the page (short pull)']), 'environment')
  assert.equal(classifyMobileRun(['FAIL pull at top refetches the feed', 'environment: socket hang up']), 'app')
  assert.equal(classifyMobileRun(['PASS a', 'PASS b']), 'pass')
  assert.equal(classifyMobileRun([]), 'environment')
  assert.equal(classifyMobileRun(['PASS a', 'OUTCOME app']), 'app')
  assert.ok(isEnvironmentMessage('Could not start a new session'))
  assert.ok(!isEnvironmentMessage('expected 3 to equal 4'))
})

test('the summary names the kind of failure', () => {
  const md = summaryMarkdown('Chrome (Android)', 'environment', [{ ok: true, what: 'pull at top refetches the feed' }], ['pull at top (427 CSS px, try 1): touchmove {"moves":7}'])
  assert.match(md, /environment, not the app/)
  assert.match(md, /\| PASS \| pull at top refetches the feed \|/)
  assert.match(summaryMarkdown('Mobile Safari (iOS)', 'app', [{ ok: false, what: 'x' }]), /❌.*the app/)
})
