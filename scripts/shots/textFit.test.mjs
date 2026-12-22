import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { KEPT_PREVIEWS, TEXT_FIT_RULES, judgeTextFit, renderTextFitMarkdown, textSizesFrom, variantKey } from './lib/textFit.mjs'
import { diffBaseline } from './lib/uiConsistency.mjs'

test('reads every text size from constants/textSize.ts, in order', () => {
  const sizes = textSizesFrom(readFileSync('constants/textSize.ts', 'utf8'))
  assert.equal(sizes[0], 'small')
  assert.ok(sizes.includes('default') && sizes.includes('xlarge'))
  // A size added to the setting is checked with no change here.
  assert.deepEqual(textSizesFrom(`TEXT_SIZE_OPTIONS = [{ id: 'default' }, { id: 'huge' }]`), ['default', 'huge'])
  assert.throws(() => textSizesFrom('nothing here'))
})

test('counts clamped and spilling text once per distinct text', () => {
  const { counts, examples } = judgeTextFit({
    clamped: [{ text: 'Zilker Park Sand Courts' }, { text: 'Zilker Park Sand Courts' }],
    spills: [{ text: '$12', how: 'past its box' }, { text: 'Join', how: 'outside its card' }],
    docWidth: 320, viewportWidth: 320,
  })
  assert.deepEqual(counts, { 'text-clamped': 1, 'text-spill': 2 })
  assert.equal(examples['text-spill'][0], '"$12" past its box')
})

test('text a separate button is drawn over counts once', () => {
  const { counts, examples } = judgeTextFit({
    clamped: [], spills: [],
    covered: [{ text: 'Pease Park · Grass', by: 'Join' }, { text: 'Pease Park · Grass', by: 'Join' }],
    docWidth: 320, viewportWidth: 320,
  })
  assert.deepEqual(counts, { 'text-covered': 1 })
  assert.equal(examples['text-covered'][0], '"Pease Park · Grass" under "Join"')
})

test('a page wider than the window is one finding', () => {
  assert.deepEqual(judgeTextFit({ clamped: [], spills: [], docWidth: 340, viewportWidth: 320 }).counts, { 'page-overflow': 1 })
  assert.deepEqual(judgeTextFit({ clamped: [], spills: [], docWidth: 321, viewportWidth: 320 }).counts, {})
})

test('the baseline is kept per viewport and text size', () => {
  const key = variantKey('small', 'xlarge')
  assert.equal(key, 'small@xlarge')
  const results = [{ screen: 'events-feed', viewport: key, counts: { 'text-clamped': 3 }, examples: { 'text-clamped': ['"a"'] } }]
  assert.equal(diffBaseline(results, { 'events-feed': { [key]: { 'text-clamped': 3 } } }).failures.length, 0)
  const worse = diffBaseline(results, { 'events-feed': { [key]: { 'text-clamped': 2 } } })
  assert.equal(worse.failures[0].rule, 'text-clamped')
  // The same count at another size is a different entry.
  assert.equal(diffBaseline(results, { 'events-feed': { 'small@default': { 'text-clamped': 3 } } }).failures.length, 1)
  const md = renderTextFitMarkdown({ results, diff: worse, sizes: ['default', 'xlarge'] })
  assert.match(md, /text-clamped \| 0 \| 3/)
})

// Dec 11 2026: the nightly text size check went red for four nights with no code change, because
// fixture dates follow "now" and a tournament tile that fit "5–6" was cut off at "19–20". The check
// now always measures one fixed late-month day, so its result can't depend on the day it runs.
test('the text size check measures a fixed late-month day, whatever day it runs', async () => {
  const { textFitNow, TIME_ZONE } = await import('./fixtures/time.mjs')
  const day = d => new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, day: 'numeric', hour: 'numeric', hourCycle: 'h23' }).format(d)
  for (const real of ['2026-12-01T12:00:00Z', '2026-12-11T15:00:00Z', '2026-12-31T23:00:00Z', '2027-03-08T12:00:00Z', '2027-07-04T12:00:00Z']) {
    assert.equal(day(textFitNow(new Date(real))), '22, 10', `run on ${real}`)
  }
  // Runs on different days of one month measure the same instant.
  assert.equal(textFitNow(new Date('2026-12-02T12:00:00Z')).getTime(), textFitNow(new Date('2026-12-30T12:00:00Z')).getTime())
  const flow = readFileSync('scripts/shots/text-fit-flow.mjs', 'utf8')
  assert.match(flow, /visitScreens\(\s*\{[^}]*now: textFitNow\(\)/, 'text-fit-flow.mjs passes textFitNow() to visitScreens')
})

test('a chart label past its drawing is one finding per label (#707)', () => {
  const { counts, examples } = judgeTextFit({
    clamped: [], spills: [],
    svgCut: [{ text: 'Passing', by: 11 }, { text: 'Serving', by: 11 }, { text: 'Passing', by: 12 }],
    docWidth: 390, viewportWidth: 390,
  })
  assert.deepEqual(counts, { 'svg-text-cut': 2 })
  assert.equal(examples['svg-text-cut'][0], '"Passing" past its drawing by 11px')
})

// Dec 19 2026: the baseline was empty and screenshots at Largest still showed these four.
test('split words, words over words, words off their tile and off the side each count once (#605)', () => {
  const { counts, examples } = judgeTextFit({
    clamped: [], spills: [],
    broken: [{ word: 'Messages', text: 'Messages' }, { word: 'Messages', text: 'Messages' }, { word: 'Thompson', text: 'Emma Thompson' }],
    // The same two texts in either order are one finding.
    overlaps: [{ text: 'Free', by: 'Squarespace' }, { text: 'Squarespace', by: 'Free' }],
    offTile: [{ text: 'Directions', how: '28px wide' }, { text: 'Directions', how: '29px wide' }],
    offScreen: [{ text: 'See all', by: 12 }],
    docWidth: 320, viewportWidth: 320,
  })
  assert.deepEqual(counts, { 'word-broken': 2, 'text-overlap': 1, 'text-off-tile': 1, 'off-screen': 1 })
  assert.equal(examples['word-broken'][1], '"Thompson" in "Emma Thompson"')
  for (const rule of Object.keys(counts)) assert.ok(TEXT_FIT_RULES[rule], rule)
})

// Dec 19 2026: zero findings, and at Largest the court card's pill still cut "Purple: 2 wins in a row".
test('words against the edge of their tile count once each, however far (#605)', () => {
  const { counts, examples } = judgeTextFit({
    clamped: [], spills: [],
    atEdge: [
      { text: 'Purple: 2 wins in a row', how: "cut by its tile's round corner (8px)" },
      { text: 'Purple: 2 wins in a row', how: "cut by its tile's round corner (2px)" },
      { text: 'Undo', how: 'touching the side of its tile' },
    ],
    docWidth: 320, viewportWidth: 320,
  })
  assert.deepEqual(counts, { 'text-at-edge': 2 })
  assert.equal(examples['text-at-edge'][1], '"Undo" touching the side of its tile')
  assert.ok(TEXT_FIT_RULES['text-at-edge'])
})

test('only the previews kept on purpose may end in "…" (#605)', () => {
  const measured = id => judgeTextFit({ clamped: [{ text: 'Could you help run the clinic', id }], spills: [], docWidth: 320, viewportWidth: 320 }).counts
  for (const id of KEPT_PREVIEWS) assert.deepEqual(measured(id), {})
  assert.deepEqual(measured('club-name'), { 'text-clamped': 1 })
  assert.deepEqual(measured(null), { 'text-clamped': 1 })
  // Each one is still a preview in the app, so a renamed testID can't leave a dead exception behind.
  const sources = ['components/chat/ChatListParts.tsx', 'components/event/EventSummary.tsx'].map(f => readFileSync(f, 'utf8')).join('\n')
  for (const id of KEPT_PREVIEWS) assert.ok(sources.includes(`testID="${id}"`), id)
})

// Every screen reached zero for every rule on Dec 19 2026, the admins' metrics tables last.
test('no finding of any rule is accepted on any screen, at any size (#605)', () => {
  const { _notes, ...screens } = JSON.parse(readFileSync('scripts/shots/text-fit-baseline.json', 'utf8'))
  assert.deepEqual(Object.keys(screens), [], 'let the words wrap (useWrappingRow, minWidth: 0 beside flex: 1, maxWidth 100% on a pill) instead of accepting a finding')
})

// The tournament form's middle steps were opened by no check, so at Large on a 320-px phone the
// Max teams stepper left its card, and at Extra large its + was off the side (Dec 19 2026).
test('every step of the tournament form is a screen the checks open (#605)', async () => {
  const { SCREENS } = await import('./screens.mjs')
  const wizard = readFileSync('components/tournament/create/TournamentWizard.tsx', 'utf8')
  const steps = new Set([...wizard.matchAll(/ = wide \|\| step === (\d+)/g)].map(m => Number(m[1])))
  assert.ok(steps.size >= 2, `found ${steps.size} steps in TournamentWizard.tsx`)
  const opened = new Set(Object.values(SCREENS).filter(s => /^\/tournament\/(create|edit)/.test(s.route))
    .map(s => (s.actions ?? []).filter(a => a.tap === 'tournament-wizard-continue').length))
  assert.deepEqual([...steps].filter(n => !opened.has(n)), [], 'add the step to scripts/shots/screens.mjs (wizardSteps)')
  assert.ok(readFileSync('components/tournament/create/SaveButtons.tsx', 'utf8').includes('testID="tournament-wizard-continue"'))
  // Each rule on the second step is changed in a sheet, which is a screen too.
  const lines = [...readFileSync('components/tournament/create/PlaysStep.tsx', 'utf8').matchAll(/testID="(tournament-line-\w+)"/g)].map(m => m[1])
  assert.ok(lines.length >= 4)
  const taps = new Set(Object.values(SCREENS).flatMap(s => (s.actions ?? []).map(a => a.tap)))
  assert.deepEqual(lines.filter(id => !taps.has(id)), [], 'open the sheet in scripts/shots/screens.mjs')
})
