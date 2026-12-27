import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actionFillsFrom, baselineFrom, buttonPairs, diffBaseline, fontTokensFrom, judge, renderMarkdown, RULES } from './lib/uiConsistency.mjs'

const tokens = [11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 26, 28, 32, 34]

test('font tokens come from constants/theme.ts', () => {
  const found = fontTokensFrom(readFileSync(new URL('../../constants/theme.ts', import.meta.url), 'utf8'))
  for (const n of [11, 12, 14, 18, 24, 34]) assert.ok(found.includes(n), `${n} is a token`)
  assert.ok(!found.includes(19))
})

test('fontTokensFrom reads only the size, heading, emoji and watermark blocks', () => {
  const src = `export const theme = {
    spacing: { md: 19 },
    font: {
      size: { xs: 11, md: 14 }, // floor
      weight: { bold: '700' },
      heading: { lg: 26 },
      emoji: { md: 40 },
    },
  }`
  assert.deepEqual(fontTokensFrom(src), [11, 14, 26, 40])
})

test('a small Back, a native title and a system font are findings', () => {
  const { counts, examples } = judge({
    backs: [{ label: 'Go back', w: 30, h: 30 }, { label: 'Back', w: 44, h: 44 }],
    nativeTitles: [{ text: 'Account settings', size: 18, family: 'system-ui' }],
    texts: [
      { text: 'Account settings', family: 'system-ui', size: 18 },
      { text: 'Username', family: 'Outfit_500Medium', size: 13 },
      { text: '', family: 'ionicons', size: 22 },
      { text: '12', family: 'Menlo', size: 13 },
    ],
    controls: [],
    docWidth: 390, viewportWidth: 390,
  }, { viewport: 'mobile', tokens })
  assert.deepEqual(counts, { 'back-control': 1, 'screen-title': 1, 'font-family': 1 })
  assert.match(examples['back-control'][0], /30×30/)
})

test('icon glyph sizes are not type tokens; off-token text sizes are', () => {
  const { counts } = judge({ texts: [{ text: 'x', family: 'ionicons', size: 23 }, { text: 'Score', family: 'Outfit_800ExtraBold', size: 96 }], docWidth: 0, viewportWidth: 0 }, { viewport: 'mobile', tokens })
  assert.deepEqual(counts, { 'font-token': 1 })
})

test('tap targets count on phones only, and never inline text links', () => {
  const m = { controls: [{ label: 'All', w: 46, h: 32 }, { label: 'Terms', w: 40, h: 18, inline: true }, { label: 'Join', w: 120, h: 44 }], docWidth: 0, viewportWidth: 0 }
  assert.deepEqual(judge(m, { viewport: 'mobile', tokens }).counts, { 'tap-target-44': 1 })
  assert.deepEqual(judge(m, { viewport: 'desktop', tokens }).counts, {})
})

test('the same finding repeated on a screen counts once', () => {
  const texts = Array.from({ length: 10 }, () => ({ text: 'Maya Chen', family: '-apple-system', size: 14 }))
  assert.deepEqual(judge({ texts: [...texts, { text: 'Zoey Lin', family: '-apple-system', size: 14 }], docWidth: 0, viewportWidth: 0 }, { viewport: 'desktop', tokens }).counts, { 'font-family': 2 })
})

test('content inside the 24 pt gutter is a finding on phones only (#626)', () => {
  const m = { gutters: [{ label: 'Players', x: 16 }, { label: 'Back', x: 8 }] }
  assert.deepEqual(judge(m, { viewport: 'mobile', tokens }).counts, { 'page-gutter': 2 })
  assert.deepEqual(judge(m, { viewport: 'desktop', tokens }).counts, {})
})

test('a text field under 16 px is a finding on phones only (#641)', () => {
  const m = { fields: [{ label: 'Message', size: 14 }, { label: 'Search', size: 16 }, { label: 'Title', size: 15.9 }] }
  assert.deepEqual(judge(m, { viewport: 'mobile', tokens }).counts, { 'input-zoom': 2 })
  assert.deepEqual(judge(m, { viewport: 'desktop', tokens }).counts, {})
})

test('a page wider than the viewport is a finding', () => {
  assert.deepEqual(judge({ docWidth: 420, viewportWidth: 390 }, { viewport: 'mobile', tokens }).counts, { 'page-overflow': 1 })
  // Something spilling out of a card counts once per instance (Nov 30 2026: the share button).
  assert.deepEqual(judge({ cardOverflows: ['"Share" past the card\'s edge', '"Share" past the card\'s edge', '"6:00pm" wider than its box'] }, { viewport: 'mobile', tokens }).counts, { 'card-overflow': 2 })
  assert.deepEqual(judge({ docWidth: 391, viewportWidth: 390 }, { viewport: 'mobile', tokens }).counts, {})
})

test('the baseline only lets counts stay or shrink', () => {
  const r = (screen, viewport, counts) => ({ screen, viewport, counts, examples: {} })
  const baseline = baselineFrom([r('settings', 'mobile', { 'back-control': 1, 'tap-target-44': 3 })])
  assert.deepEqual(baseline, { settings: { mobile: { 'back-control': 1, 'tap-target-44': 3 } } })

  const same = diffBaseline([r('settings', 'mobile', { 'back-control': 1, 'tap-target-44': 3 })], baseline)
  assert.equal(same.failures.length, 0)
  assert.equal(same.improved.length, 0)

  const worse = diffBaseline([r('settings', 'mobile', { 'back-control': 2, 'tap-target-44': 3 }), r('host', 'mobile', { 'screen-title': 1 })], baseline)
  assert.deepEqual(worse.failures.map(f => `${f.screen}:${f.rule}:${f.base}→${f.count}`), ['settings:back-control:1→2', 'host:screen-title:0→1'])

  const better = diffBaseline([r('settings', 'mobile', { 'tap-target-44': 1 })], baseline)
  assert.equal(better.failures.length, 0)
  assert.deepEqual(better.improved.map(i => `${i.rule}:${i.base}→${i.count}`), ['back-control:1→0', 'tap-target-44:3→1'])
})

test('a screen that did not load is not reported as improved', () => {
  const baseline = { settings: { mobile: { 'back-control': 1 } } }
  assert.equal(diffBaseline([], baseline).improved.length, 0)
})

test('the summary names the rule, screen and fix for each new finding', () => {
  const results = [{ screen: 'notifications', viewport: 'mobile', counts: { 'screen-title': 1 }, examples: { 'screen-title': ['"Notifications" 18px system-ui'] } }]
  const md = renderMarkdown({ results, diff: diffBaseline(results, {}) })
  assert.match(md, /❌ UI consistency: 1 new finding/)
  assert.match(md, /\| screen-title \| notifications \| mobile \| 1 \(0\) \|/)
  assert.ok(md.includes(RULES['screen-title']))
})

test('action fills come from the light palette', () => {
  const fills = actionFillsFrom(readFileSync(new URL('../../constants/theme.ts', import.meta.url), 'utf8'))
  assert.equal(fills.length, 3)
  for (const f of fills) assert.match(f, /^rgb\(\d+, \d+, \d+\)$/)
})

test('button-shape: a filled action must be a pill; tiles, chips of other colours, picked choices, card strips and big pads are not actions', () => {
  const purple = 'rgb(116, 69, 247)'
  const m = { controls: [
    { label: 'Send', w: 44, h: 44, fill: { bg: purple, h: 44, radius: 10 } },
    { label: 'Join', w: 62, h: 44, fill: { bg: purple, h: 28, radius: 999 } },
    { label: 'Player', w: 147, h: 36, fill: { bg: 'rgb(247, 243, 255)', h: 36, radius: 10 } },
    { label: 'Point Team A', w: 300, h: 260, fill: { bg: purple, h: 260, radius: 24 } },
    { label: '', w: 40, h: 40, fill: { bg: purple, h: 40, radius: 4 } },
    { label: 'Overview', w: 90, h: 44, choice: true, fill: { bg: purple, h: 44, radius: 12 } },
    { label: 'Find a team', w: 340, h: 44, fill: { bg: purple, h: 44, radius: 0 } },
  ], docWidth: 0, viewportWidth: 0 }
  const { counts, examples } = judge(m, { viewport: 'desktop', tokens, actionFills: [purple] })
  assert.deepEqual(counts, { 'button-shape': 1 })
  assert.match(examples['button-shape'][0], /Send/)
})

test('card-outline: an outlined card without a shadow counts; inputs, pills, tiles and other colours do not (#443)', () => {
  const line = 'rgb(228, 218, 245)'
  const m = { outlined: [
    { label: 'Ana cheered you', color: line, radius: 16, w: 340, h: 88 },
    { label: 'Sand', color: line, radius: 999, w: 80, h: 36 },
    { label: '', color: line, radius: 10, w: 40, h: 40 },
    { label: 'Error', color: 'rgb(190, 24, 93)', radius: 16, w: 340, h: 60 },
    { label: 'Table', color: line, radius: 4, w: 340, h: 200 },
    // #626: a field (time picker, location search) and an option to pick are outlined on purpose.
    { label: '12 1 2 3 : 00 05', color: line, radius: 16, w: 312, h: 46, field: true },
    { label: 'Invite only Owner adds members', color: line, radius: 16, w: 167, h: 70, field: true },
  ], docWidth: 0, viewportWidth: 0 }
  const { counts, examples } = judge(m, { viewport: 'mobile', tokens, outlineColor: line })
  assert.deepEqual(counts, { 'card-outline': 1 })
  assert.match(examples['card-outline'][0], /Ana cheered you/)
})

test('outlineColorFrom reads lightColors.border', async () => {
  const { outlineColorFrom } = await import('./lib/uiConsistency.mjs')
  assert.equal(outlineColorFrom("export const lightColors = {\n  border: '#E4DAF5',\n}\n"), 'rgb(228, 218, 245)')
})

// #528: CI runs strict, so a fix has to be banked in the PR that made it.
test('strict: a count under the baseline fails, and the summary says what to commit', () => {
  const r = (screen, viewport, counts) => ({ screen, viewport, counts, examples: {} })
  const baseline = { settings: { mobile: { 'tap-target-44': 3 } } }
  const better = [r('settings', 'mobile', { 'tap-target-44': 1 })]
  assert.equal(diffBaseline(better, baseline).slack, false)
  const strict = diffBaseline(better, baseline, { strict: true })
  assert.equal(strict.slack, true)
  const md = renderMarkdown({ results: better, diff: strict })
  assert.match(md, /❌ UI consistency: the baseline allows more than this build has/)
  assert.match(md, /ui-consistency-baseline\.next\.json/)
  assert.equal(diffBaseline([r('settings', 'mobile', { 'tap-target-44': 3 })], baseline, { strict: true }).slack, false)
})

test('field-focus-box: a text field drawing the browser focus box counts, on phone and desktop', () => {
  const m = { fields: [{ label: 'Message', size: 16, focusBox: true }, { label: 'Search', size: 16, focusBox: false }] }
  for (const viewport of ['mobile', 'desktop']) {
    const { counts, examples } = judge(m, { viewport, tokens: [] })
    assert.deepEqual(counts, { 'field-focus-box': 1 })
    assert.match(examples['field-focus-box'][0], /Message/)
  }
})

// #708: New game, Create club and Create tournament each labelled their fields a different way.
test('form-label: on a form, a field label not drawn like FormField counts; elsewhere it does not', () => {
  const m = { formLabels: [
    { text: 'Title', size: 11, weight: '700', spacing: '0.8px', transform: 'uppercase', ok: true },
    { text: 'Club name', size: 12, weight: '500', spacing: 'normal', transform: 'none', ok: false },
  ] }
  const onForm = judge(m, { viewport: 'mobile', tokens: [], form: true })
  assert.deepEqual(onForm.counts, { 'form-label': 1 })
  assert.match(onForm.examples['form-label'][0], /Club name.*12px/)
  assert.deepEqual(judge(m, { viewport: 'desktop', tokens: [], form: false }).counts, {})
  assert.ok(RULES['form-label'])
})

test('button-pair-height: a pill pair side by side must share one height (#798)', () => {
  const pill = (label, left, h, top = 400) => ({ label, w: 124, h: 52, inline: false, pill: { top, left, right: left + 124, h } })
  // Cancel 52 beside Delete 50: the Dec 27 2026 finding.
  const pair = [pill('Cancel', 67, 52), pill('Delete', 199, 50)]
  assert.deepEqual(buttonPairs(pair).map(([a, b]) => [a.label, b.label]), [['Cancel', 'Delete']])
  const { counts } = judge({ controls: pair, docWidth: 390, viewportWidth: 390 }, { viewport: 'desktop', tokens: [] })
  assert.equal(counts['button-pair-height'], 1)
  // The same heights, stacked rows (different tops), far apart, or 1 px of rounding: no finding.
  assert.deepEqual(buttonPairs([pill('Cancel', 67, 50), pill('Delete', 199, 50)]), [])
  assert.deepEqual(buttonPairs([pill('Leave game', 24, 50, 710), pill('Stay in', 24, 52, 768)]), [])
  assert.deepEqual(buttonPairs([pill('A', 0, 52), { ...pill('B', 300, 50) }]), [])
  assert.deepEqual(buttonPairs([pill('A', 0, 50.6), pill('B', 132, 50)]), [])
  // Chips (under 36) and big tiles (over 60) are not buttons for this rule.
  assert.deepEqual(buttonPairs([pill('chip', 0, 34), pill('chip 2', 132, 36)]), [])
  assert.ok(RULES['button-pair-height'])
})
