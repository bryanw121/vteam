import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'

// The installed app is checked on both phones with one set of Maestro flows (#493, Dec 4 2026):
// Android nightly since #361, iPhone from the store launch on. Both workflows run e2e/android/flows,
// and a flow that can only work on one platform says so with a tag the other run skips.
const ROOT = join(__dirname, '..')
const FLOWS = join(ROOT, 'e2e/android/flows')
/** Flows still to be proved on a device: nightly and by hand, never on a PR (Dec 21 2026). */
const NEW = join(ROOT, 'e2e/android/flows-new')
const all = [FLOWS, NEW].flatMap(dir => readdirSync(dir).filter(n => /\.yaml$/.test(n) && n !== 'config.yaml').map(n => ({ f: n, src: readFileSync(join(dir, n), 'utf8') })))
const numbered = all.filter(({ f }) => /^\d/.test(f))
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

it('the Android and iPhone runs use the same flows', () => {
  // Both run the same files one at a time (each failure described as it happens).
  const android = read('e2e/android/run.sh')
  expect(android).toMatch(/FLOWS=\(e2e\/android\/flows\/\[0-9\]\*\.yaml\)/)
  expect(android).toMatch(/maestro .*test "\$FLOW"/)
  const ios = read('e2e/ios/run.sh')
  expect(ios).toMatch(/FLOWS=\(e2e\/android\/flows\/\[0-9\]\*\.yaml\)/)
  expect(ios).toMatch(/maestro .*test "\$FLOW" --exclude-tags android-only/)
})

it('a flow that uses an Android-only step is tagged android-only', () => {
  // Android's system back button and hardware keys have no iPhone counterpart.
  const androidOnly = /^\s*- (back|pressKey: (Back|Home))\b/m
  for (const { f, src } of numbered) {
    if (androidOnly.test(src)) expect(`${f}: ${src.match(/^tags: \[(.*)\]/m)?.[1] ?? ''}`).toMatch(/android-only/)
  }
})

it('flows both phones run never wait on an id the iPhone tree drops', () => {
  // XCUITest sometimes leaves these identifiers out while their text is on screen (Dec 5 2026:
  // 02-guest-event-link timed out on event-hero-title in 2 of 3 iPhone runs with the page drawn).
  // Wait on the text instead, or tag the flow android-only.
  const IOS_UNRELIABLE_IDS = ['event-hero-title']
  for (const { f, src } of all) {
    if (/^tags: \[.*android-only/m.test(src)) continue
    for (const id of IOS_UNRELIABLE_IDS) expect(`${f}: ${src.includes(`id: ${id}`) ? id : ''}`).toBe(`${f}: `)
  }
})

it('a flow that opens a link taps a late iOS "Open in VTeam?" prompt inside a retry', () => {
  // Dec 6 2026: the prompt came a minute after openLink, past the one-time wait for it.
  for (const { f, src } of numbered) {
    if (!/^\s*- openLink:/m.test(src)) continue
    const retry = src.slice(src.indexOf('- retry:'))
    expect(`${f}: ${src.includes('- retry:') && /Open in.*VTeam[\s\S]*tapOn: "Open"/.test(retry)}`).toBe(`${f}: true`)
  }
})

it('a link is given time with Maestro quiet, before and inside the retry', () => {
  // Dec 18 2026: on the iPhone simulator the "Open in VTeam?" prompt, and then the link itself, came
  // only once Maestro stopped reading the screen, and a retried wait returned at once.
  const quiet = /- evalScript: \$\{\(function \(t\) \{ while .*Date\.now\(\) \+ 5000\)\}/
  for (const { f, src } of all) {
    if (!/^\s*- openLink:/m.test(src)) continue
    expect(`${f}: ${quiet.test(src.slice(src.indexOf('- retry:')))}`).toBe(`${f}: true`)
  }
})

it('a flow that swipes the feed waits for its games first', () => {
  // Dec 19 2026 (iPhone run 50458248955): the header's pills show while the feed loads, so a flow that
  // waited only for them swiped a feed with nothing to scroll, then failed on the header.
  for (const { f, src } of numbered) {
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

it('no flow waits for a link by the title of the game it opens', () => {
  // Dec 21 2026 (iPhone run 50877077977): Events shows the title on the game's card, so the wait passed
  // with the link still unopened and the next step failed. Wait for words only the game page has.
  const titles = [...read('e2e/android/fixture.mjs').matchAll(/TITLE = `\[e2e \$\{tag\}\] ([^`]+)`/g)].map(m => m[1])
  expect(titles.length).toBeGreaterThan(0)
  expect(all.flatMap(({ f, src }) => titles.filter(t => src.includes(t)).map(t => `${f}: ${t}`))).toEqual([])
})

it('every numbered flow is run, and a flow still to be proved is never run on a PR', () => {
  // The runs took 0*.yaml only: a flow numbered 10 was skipped without a word.
  for (const p of ['e2e/ios/run.sh', 'e2e/android/run.sh']) {
    const src = read(p)
    expect(src).not.toMatch(/flows\/0\*|\/0\*\.log/)
    // On trial, a failure is a warning (a red night would cry wolf); a crash still fails the run.
    expect(src).toMatch(/if on_trial "\$NAME"; then\n\s+echo "::warning/)
    expect(src).toMatch(/! crashed "\$OUT\/\$1\.log"/)
    expect(src).toMatch(/\[ "\$\{NEW_FLOWS:-0\}" = 1 \] && FLOWS\+=\(e2e\/android\/flows-new\/\[0-9\]\*\.yaml\)/)
  }
  for (const w of ['ios-app.yml', 'android-app.yml']) {
    expect(read(`.github/workflows/${w}`)).toContain("NEW_FLOWS: ${{ github.event_name != 'pull_request' && '1' || '0' }}")
  }
  const numbers = numbered.map(({ f }) => f.slice(0, 2))
  expect(numbers).toEqual([...new Set(numbers)])
})

it('the iPhone run skips an Android-only flow itself', () => {
  // Dec 23 to 26 2026: --exclude-tags does nothing for a flow given by its file name, so Android's Back
  // ran and failed on iPhone every night.
  const ios = read('e2e/ios/run.sh')
  const skip = ios.search(/if grep -qE '\^tags: \\\[\.\*android-only' "\$FLOW"; then .*continue; fi/)
  expect(skip).toBeGreaterThan(-1)
  expect(skip).toBeLessThan(ios.indexOf('run_flow "$NAME" &&'))
})

it("the chat flow's wait matches the message box as both phones read it", () => {
  // Android reads the placeholder; iPhone reads the label, then the placeholder.
  const src = all.find(({ f }) => f === '09-chat-send.yaml')!.src
  const expected = new RegExp(`^${/EXPECT: "(.*)"/.exec(src)![1]}$`)
  for (const box of ['Message…', 'Message', 'Message Message…']) expect(box).toMatch(expected)
  expect('Message deleted').not.toMatch(expected)
})

it('a flow that types over a field the app fills in empties it first', () => {
  // Dec 26 2026: typing added to the game's own name, so the cleanup by title never found the game.
  for (const { f, src } of all) {
    const tap = src.indexOf('id: host-title-input\n- ')
    const type = src.indexOf('- inputText:')
    if (tap < 0 || type < 0) continue
    expect(`${f}: ${src.slice(tap, type).includes('- eraseText')}`).toBe(`${f}: true`)
  }
})

it('a flow gives iOS a minute or more to hand over a link', () => {
  // Dec 26 2026 (#723, run 51996904156): SpringBoard passed the link on 34 s after "Open" was tapped, and
  // the wait had given up. run.sh logs when the app got it ("The link's way to the app").
  for (const { f, src } of all) {
    if (!/^\s*- openLink:/m.test(src)) continue
    const waits = [...src.slice(src.indexOf('- retry:')).matchAll(/timeout: (\d+)/g)].map(m => Number(m[1]))
    expect(`${f}: ${waits[0] >= 60_000}`).toBe(`${f}: true`)
  }
  expect(read('e2e/ios/run.sh')).toContain('eventMessage CONTAINS "UIOpenURL"')
})
