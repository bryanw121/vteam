import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'

// The installed app is checked on both phones with one set of Maestro flows (#493, Dec 4 2026):
// Android nightly since #361, iPhone from the store launch on. Both workflows run e2e/android/flows,
// and a flow that can only work on one platform says so with a tag the other run skips.
const ROOT = join(__dirname, '..')
const FLOWS = join(ROOT, 'e2e/android/flows')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

it('the Android and iPhone runs use the same flows', () => {
  // Both run the same files one at a time (each failure described as it happens).
  const android = read('e2e/android/run.sh')
  expect(android).toMatch(/for FLOW in e2e\/android\/flows\/0\*\.yaml/)
  expect(android).toMatch(/maestro .*test "\$FLOW"/)
  const ios = read('e2e/ios/run.sh')
  expect(ios).toMatch(/for FLOW in e2e\/android\/flows\/0\*\.yaml/)
  expect(ios).toMatch(/maestro .*test "\$FLOW" --exclude-tags android-only/)
})

it('a flow that uses an Android-only step is tagged android-only', () => {
  // Android's system back button and hardware keys have no iPhone counterpart.
  const androidOnly = /^\s*- (back|pressKey: (Back|Home))\b/m
  for (const f of readdirSync(FLOWS).filter(n => /^\d.*\.yaml$/.test(n))) {
    const src = readFileSync(join(FLOWS, f), 'utf8')
    if (androidOnly.test(src)) expect(`${f}: ${src.match(/^tags: \[(.*)\]/m)?.[1] ?? ''}`).toMatch(/android-only/)
  }
})

it('flows both phones run never wait on an id the iPhone tree drops', () => {
  // XCUITest sometimes leaves these identifiers out while their text is on screen (Dec 5 2026:
  // 02-guest-event-link timed out on event-hero-title in 2 of 3 iPhone runs with the page drawn).
  // Wait on the text instead, or tag the flow android-only.
  const IOS_UNRELIABLE_IDS = ['event-hero-title']
  for (const f of readdirSync(FLOWS).filter(n => /\.yaml$/.test(n))) {
    const src = readFileSync(join(FLOWS, f), 'utf8')
    if (/^tags: \[.*android-only/m.test(src)) continue
    for (const id of IOS_UNRELIABLE_IDS) expect(`${f}: ${src.includes(`id: ${id}`) ? id : ''}`).toBe(`${f}: `)
  }
})

it('a flow that opens a link taps a late iOS "Open in VTeam?" prompt inside a retry', () => {
  // Dec 6 2026: the prompt came a minute after openLink, past the one-time wait for it.
  for (const f of readdirSync(FLOWS).filter(n => /^\d.*\.yaml$/.test(n))) {
    const src = readFileSync(join(FLOWS, f), 'utf8')
    if (!/^\s*- openLink:/m.test(src)) continue
    const retry = src.slice(src.indexOf('- retry:'))
    expect(`${f}: ${src.includes('- retry:') && /Open in.*VTeam[\s\S]*tapOn: "Open"/.test(retry)}`).toBe(`${f}: true`)
  }
})

it('a link is given time with Maestro quiet, before and inside the retry', () => {
  // Dec 18 2026: on the iPhone simulator the "Open in VTeam?" prompt, and then the link itself, came
  // only once Maestro stopped reading the screen, and a retried wait returned at once.
  const quiet = /- evalScript: \$\{\(function \(t\) \{ while .*Date\.now\(\) \+ 5000\)\}/
  for (const f of readdirSync(FLOWS).filter(n => /\.yaml$/.test(n))) {
    const src = readFileSync(join(FLOWS, f), 'utf8')
    if (!/^\s*- openLink:/m.test(src)) continue
    expect(`${f}: ${quiet.test(src.slice(src.indexOf('- retry:')))}`).toBe(`${f}: true`)
  }
})

it('a flow that swipes the feed waits for its games first', () => {
  // Dec 19 2026 (iPhone run 50458248955): the header's pills show while the feed loads, so a flow that
  // waited only for them swiped a feed with nothing to scroll, then failed on the header.
  for (const f of readdirSync(FLOWS).filter(n => /^\d.*\.yaml$/.test(n))) {
    const src = readFileSync(join(FLOWS, f), 'utf8')
    const swipe = src.search(/^\s*- (swipe|scroll)\b/m)
    if (swipe < 0) continue
    expect(`${f}: ${/extendedWaitUntil:\s+visible:\s+id: feed-day-/.test(src.slice(0, swipe))}`).toBe(`${f}: true`)
  }
})

it('a failed iPhone flow says what it was reading, before a fresh Maestro looks', () => {
  // Dec 18 2026 (#723, run 50330904101): the log showed the game page the flow had failed to find,
  // because only a new Maestro's view was printed. The flow's own view comes first.
  const ios = read('e2e/ios/run.sh')
  // Swipes are logged at "info", which `log show` leaves out unless asked; the steps carry each tap's result.
  expect(ios).toMatch(/log show --info --start "\$SINCE" --predicate 'process CONTAINS "maestro-driver"'/)
  expect(ios).toContain('node e2e/mobile/flow-saw.mjs steps "$OUT/$1"')
  const failed = ios.indexOf('FAILED_FLOWS="${FAILED_FLOWS:+')
  const saw = ios.indexOf('saw "$NAME"', failed)
  expect(saw).toBeGreaterThan(failed)
  expect(saw).toBeLessThan(ios.indexOf('describe-screen.js "Screen after $NAME failed"'))
  expect(ios.indexOf('steps "$NAME"', saw)).toBeGreaterThan(saw)
})

it('a flow that passed only after a retry says so, on both phones', () => {
  // Dec 20 2026 (#723, run 50642710642): 02-guest-event-link took twice its usual time and the log said "[Passed]".
  for (const p of ['e2e/ios/run.sh', 'e2e/android/run.sh']) {
    const src = read(p)
    expect(src).toContain('node e2e/mobile/retried.mjs')
    expect(src).toMatch(/::warning title=.*passed only after a retry::/)
    expect(src).toMatch(/all flows passed.*\$\{LATE_FLOWS:\+/)
  }
  // Every pass on iPhone goes through the check, the second run of a flow included.
  expect(read('e2e/ios/run.sh')).not.toMatch(/run_flow "\$NAME" && continue/)
})

it('an iPhone run where no flow ran is a failure, not "all flows passed"', () => {
  const ios = read('e2e/ios/run.sh')
  const none = ios.indexOf('if [ "$RAN" = 0 ]; then')
  expect(none).toBeGreaterThan(-1)
  expect(ios.slice(none, ios.indexOf('\nfi', none))).toMatch(/fail flows/)
  expect(none).toBeLessThan(ios.indexOf('all flows passed ('))
})
