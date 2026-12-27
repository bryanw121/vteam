/**
 * The rules behind scripts/shots/ui-consistency-flow.mjs (#377): the same kind of thing looks
 * and behaves the same on every screen. Pure, so `uiConsistency.test.mjs` checks them without a
 * browser: the flow measures each screen (`MEASURE_IN_PAGE`), `judge` counts what breaks a rule,
 * and `diffBaseline` compares the counts with `ui-consistency-baseline.json`
 * (screen → viewport → rule → count), which only shrinks.
 */

export const TAP_MIN = 44

/** Rule → what it checks and how to fix a finding (the job summary prints it). */
export const RULES = {
  'back-control': `A Back control smaller than ${TAP_MIN}×${TAP_MIN} pt. Use ScreenHeader's back (or the event page's 44-pt pill on a cover).`,
  'screen-title': 'A page title drawn by the native stack header (system font, purple) instead of ScreenHeader. Add the route to HEADERLESS_STACK_ROUTES and render <ScreenHeader>.',
  'font-family': 'Text that is not in Outfit (theme.fonts). The native stack header and a missing fontFamily fall back to the system or a serif face.',
  'font-token': 'A font size that is not a theme.font token (size, heading, emoji, watermark) at the default text size.',
  'tap-target-44': `On a phone, a button or link smaller than ${TAP_MIN} pt in either direction (inline text links excepted).`,
  'page-overflow': 'The page scrolls sideways (wider than the viewport).',
  'page-gutter': 'On a phone, page content that starts inside the 24 pt gutter (#626: tournament tabs, Make teams, the host form and Discussion used 16, so content jumped 8 pt left between screens). Use shared.scrollContent (spacing.lg); full-bleed covers, fixed bars, sheets and sideways rails are left out.',
  'input-zoom': 'On a phone, a visible text field under 16 px: iPhone Safari zooms the page when it gets focus and stays zoomed (#641). Draw TextInput from components/ui/Text (it floors web fields at 16) and size field styles with font.size.base on web.',
  'card-overflow': 'Something spills out of a card (Nov 30 2026: the share button hung over the card edge and covered the ⋯ menu): a control laid over a card that reaches its edge, two laid-over controls that cover each other, or text wider than its own box. Keep overlays inside the card (8 pt from the edge), give the card room for them, and give text room.',
  'button-shape': 'A filled action (primary, ink or lavender fill, up to 60 pt tall, with a label) that is not a pill. Use Button, or radius.full on the drawn control.',
  'field-focus-box': 'A text field that draws the browser focus box when focused (Dec 12 2026: a white or black rectangle inside the chat pill while typing on desktop). app/+html.tsx turns it off for text fields; the field shows focus on its own box (the chat pill colours its border).',
  'form-label': 'On a form (a screen marked `form` in screens.mjs: New game, New club, Edit club, the tournament wizard), a field whose label is not drawn like FormField\'s (#708: the three create forms used three label styles). Put the field in <FormField label="…"> (components/ui), or draw the label with shared.formFieldLabel.',
  'button-pair-height': 'Two pill buttons side by side (same top, up to 24 pt apart) that differ in height (Dec 27 2026, #798: Cancel 52 pt beside Delete 50, Stay in beside Leave game, Not now beside Join; the secondary outline was added on top of the same padding). Use Button for both; every variant draws the same height.',
  'card-outline': 'A card drawn with a 1 px border-coloured outline and no shadow (#443: the inbox was the last outlined list). Cards sit on the page with theme.shadow.card and no outline (shared.card); inputs, pickers, choices (radio, checkbox), chips and pills are not cards.',
}

/** Icon fonts draw glyphs, not text: their family and size aren't type choices. */
const ICON_FONT = /^(ionicons|material|materialcommunityicons|fontawesome|feather|entypo|antdesign|octicons|simplelineicons|foundation|evilicons|zocial)/i
/** Fixed-width text (scoresheet numbers, code) is allowed off the Outfit family. */
const MONO = /mono|courier|consolas|menlo/i

/** The light palette's action fills (primary, ink text, primarySoft) as computed-style rgb() strings (#388). */
export function actionFillsFrom(themeSource) {
  const at = themeSource.indexOf('lightColors')
  if (at < 0) throw new Error('constants/theme.ts: no lightColors')
  const block = themeSource.slice(at, themeSource.indexOf('\n}', at))
  const rgb = name => {
    const m = block.match(new RegExp(`\\n\\s+${name}:\\s*'#([0-9a-fA-F]{6})'`))
    if (!m) throw new Error(`constants/theme.ts: no lightColors.${name}`)
    const n = parseInt(m[1], 16)
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
  }
  return ['primary', 'text', 'primarySoft'].map(rgb)
}

/** The light palette's `border` as a computed-style rgb() string: the outline the card-outline rule looks for (#443). */
export function outlineColorFrom(themeSource) {
  const at = themeSource.indexOf('lightColors')
  const block = themeSource.slice(at, themeSource.indexOf('\n}', at))
  const m = block.match(/\n\s+border:\s*'#([0-9a-fA-F]{6})'/)
  if (!m) throw new Error('constants/theme.ts: no lightColors.border')
  const n = parseInt(m[1], 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

/** Every number inside the `size`, `heading`, `emoji` and `watermark` blocks of theme.ts's `font`. */
export function fontTokensFrom(themeSource) {
  const at = themeSource.search(/\n\s{2,4}font:\s*\{/)
  if (at < 0) throw new Error('constants/theme.ts: no `font: {` block')
  // The font block up to its closing brace at the same depth.
  let depth = 0, end = themeSource.indexOf('{', at)
  for (let i = end; i < themeSource.length; i++) {
    if (themeSource[i] === '{') depth++
    else if (themeSource[i] === '}' && --depth === 0) { end = i; break }
  }
  const block = themeSource.slice(at, end)
  const sizes = new Set()
  for (const name of ['size', 'heading', 'emoji', 'watermark']) {
    const m = block.match(new RegExp(`\\b${name}:\\s*\\{([^}]*)\\}`))
    if (!m) continue
    for (const n of m[1].replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').matchAll(/:\s*(\d+(?:\.\d+)?)/g)) sizes.add(Number(n[1]))
  }
  if (!sizes.size) throw new Error('constants/theme.ts: no font size tokens found')
  return [...sizes].sort((a, b) => a - b)
}

/**
 * Counts per rule for one measured screen (`m` from MEASURE_IN_PAGE), with a few
 * examples each for the summary. `viewport` is 'mobile' or 'desktop'.
 */
export function judge(m, { viewport, tokens, actionFills = [], outlineColor = null, form = false }) {
  const counts = {}
  const examples = {}
  // Each distinct instance counts once (the same label on ten roster rows is one finding), so a
  // screen that renders a few more rows on a slower runner doesn't change its count.
  const seen = new Set()
  const add = (rule, example) => {
    const key = `${rule}|${example}`
    if (seen.has(key)) return
    seen.add(key)
    counts[rule] = (counts[rule] ?? 0) + 1
    const list = (examples[rule] ??= [])
    if (list.length < 3 && example) list.push(example)
  }
  const tokenSet = new Set(tokens)
  for (const b of m.backs ?? []) {
    if (b.w < TAP_MIN || b.h < TAP_MIN) add('back-control', `"${b.label}" ${b.w}×${b.h}`)
  }
  for (const t of m.nativeTitles ?? []) add('screen-title', `"${t.text}" ${t.size}px ${t.family}`)
  for (const t of m.texts ?? []) {
    if (ICON_FONT.test(t.family)) continue
    if (!/^outfit/i.test(t.family) && !MONO.test(t.family)) add('font-family', `"${t.text}" in ${t.family}`)
    if (!tokenSet.has(t.size)) add('font-token', `"${t.text}" ${t.size}px`)
  }
  if (viewport === 'mobile') {
    for (const c of m.controls ?? []) {
      if (c.inline) continue
      if (c.w < TAP_MIN || c.h < TAP_MIN) add('tap-target-44', `"${c.label}" ${c.w}×${c.h}`)
    }
  }
  for (const c of m.controls ?? []) {
    const f = c.fill
    // radius 0: a strip joined to a card's edge (Find a team, a poll's tally bar), not a free-standing button.
    if (!f || !c.label || c.choice || f.radius === 0 || f.h > 60 || f.h <= 0 || !actionFills.includes(f.bg)) continue
    if (f.radius < f.h / 2 - 1) add('button-shape', `"${c.label}" ${f.h} tall, radius ${f.radius}`)
  }
  for (const [a, b] of buttonPairs(m.controls ?? [])) add('button-pair-height', `"${a.label}" ${a.pill.h} beside "${b.label}" ${b.pill.h}`)
  for (const o of m.cardOverflows ?? []) add('card-overflow', o)
  for (const b of m.outlined ?? []) {
    // A pill (chip, search field) or a small box (an icon tile) is not a card.
    if (b.field || b.color !== outlineColor || b.radius < 10 || b.radius >= b.h / 2 - 1 || b.w < 120 || b.h < 40) continue
    add('card-outline', `"${b.label}" ${b.w}×${b.h}, radius ${b.radius}`)
  }
  if (viewport === 'mobile') {
    for (const g of m.gutters ?? []) add('page-gutter', `"${g.label}" at ${g.x} px`)
    for (const f of m.fields ?? []) if (f.size < 16) add('input-zoom', `"${f.label}" ${f.size}px`)
  }
  for (const f of m.fields ?? []) if (f.focusBox) add('field-focus-box', `"${f.label}"`)
  if (form) for (const l of m.formLabels ?? []) if (!l.ok) add('form-label', `"${l.text}" ${l.size}px ${l.weight} ${l.spacing} ${l.transform}`)
  if (m.docWidth > m.viewportWidth + 1) add('page-overflow', `${m.docWidth}px wide at ${m.viewportWidth}`)
  return { counts, examples }
}

/**
 * Pill buttons that sit side by side (same top within 1 px, at most 24 px apart, 36-60 px tall)
 * but differ in height by more than 1 px (#798). Pure: `controls` from MEASURE_IN_PAGE.
 */
export function buttonPairs(controls) {
  const pills = controls.filter(c => c.pill && c.label && !c.inline && c.pill.h >= 36 && c.pill.h <= 60).sort((a, b) => a.pill.left - b.pill.left)
  const out = []
  for (let i = 0; i < pills.length; i++) {
    for (let j = i + 1; j < pills.length; j++) {
      const a = pills[i].pill, b = pills[j].pill
      if (Math.abs(a.top - b.top) > 1 || b.left - a.right > 24 || b.left < a.right - 1) continue
      if (Math.abs(a.h - b.h) > 1) out.push([pills[i], pills[j]])
    }
  }
  return out
}

/** Baseline from judged results: screen → viewport → rule → count. */
export function baselineFrom(results) {
  const b = {}
  for (const r of results) {
    for (const [rule, n] of Object.entries(r.counts)) {
      if (!n) continue
      ((b[r.screen] ??= {})[r.viewport] ??= {})[rule] = n
    }
  }
  return b
}

/**
 * New or worse findings fail (`failures`); counts under the baseline are `improved`
 * (shrink it with `npm run ui:baseline`). A screen that didn't load isn't judged, so
 * it can't count as improved. `strict` (CI, #528): improved counts fail too (`slack`),
 * so a fix is banked in the PR that made it.
 */
export function diffBaseline(results, baseline, { strict = false } = {}) {
  const failures = [], improved = []
  const seen = new Set()
  for (const r of results) {
    seen.add(`${r.screen}|${r.viewport}`)
    const base = baseline?.[r.screen]?.[r.viewport] ?? {}
    for (const [rule, n] of Object.entries(r.counts)) {
      if (n > (base[rule] ?? 0)) failures.push({ screen: r.screen, viewport: r.viewport, rule, count: n, base: base[rule] ?? 0, examples: r.examples[rule] ?? [] })
    }
    for (const [rule, n] of Object.entries(base)) {
      const now = r.counts[rule] ?? 0
      if (now < n) improved.push({ screen: r.screen, viewport: r.viewport, rule, count: now, base: n })
    }
  }
  return { failures, improved, judged: seen.size, slack: strict && improved.length > 0 }
}

/** Totals per rule across every screen and viewport, for the summary table. */
export function totals(results) {
  const t = {}
  for (const r of results) for (const [rule, n] of Object.entries(r.counts)) t[rule] = (t[rule] ?? 0) + n
  return t
}

export function renderMarkdown({ results, diff, skipped = [] }) {
  const lines = []
  const ok = !diff.failures.length && !diff.slack
  lines.push(`## ${ok ? '✅' : '❌'} UI consistency: ${diff.failures.length ? `${diff.failures.length} new finding(s)` : diff.slack ? 'the baseline allows more than this build has' : 'nothing new beyond the baseline'}`)
  lines.push('', `${diff.judged} screen × viewport combinations judged against \`scripts/shots/ui-consistency-baseline.json\` (#377).`)
  if (diff.failures.length) {
    lines.push('', '### New', '', '| Rule | Screen | Viewport | Count (baseline) | Examples |', '| --- | --- | --- | --- | --- |')
    for (const f of diff.failures) lines.push(`| ${f.rule} | ${f.screen} | ${f.viewport} | ${f.count} (${f.base}) | ${f.examples.join('; ').replace(/\|/g, '\\|')} |`)
    lines.push('', 'What each rule wants:', '', ...[...new Set(diff.failures.map(f => f.rule))].map(r => `- **${r}**: ${RULES[r]}`))
  }
  if (diff.improved.length) {
    lines.push('', `### Fewer than the baseline (${diff.improved.length}): run \`npm run ui:baseline\` and commit the smaller baseline`, '')
    if (diff.slack) lines.push('This fails in CI (#528): bank the fix in this PR. Copy `ui-consistency-baseline.next.json` from this run\'s `a11y-report-flows` artifact (`ui-consistency/`) to `scripts/shots/ui-consistency-baseline.json` (`node scripts/shots/apply-baseline.mjs <artifact folder or zip>`).', '')
    for (const i of diff.improved.slice(0, 30)) lines.push(`- ${i.screen} (${i.viewport}) ${i.rule}: ${i.base} → ${i.count}`)
  }
  const t = totals(results)
  lines.push('', '### Totals on this build', '', '| Rule | Count |', '| --- | --- |', ...Object.keys(RULES).map(r => `| ${r} | ${t[r] ?? 0} |`))
  if (skipped.length) lines.push('', `Not judged (the screen didn't load): ${skipped.join(', ')}`)
  return lines.join('\n') + '\n'
}

/**
 * Runs in the page (Playwright `evaluate`): what the rules need, from the computed styles.
 * Only what is on screen counts (inside the viewport, visible).
 */
export const MEASURE_IN_PAGE = () => {
  const visible = el => {
    const b = el.getBoundingClientRect()
    if (b.width <= 0 || b.height <= 0 || b.bottom <= 0 || b.top >= innerHeight || b.right <= 0 || b.left >= innerWidth) return false
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false
    }
    return true
  }
  const fam = el => getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim()
  const short = s => s.replace(/\s+/g, ' ').trim().slice(0, 40)

  const texts = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.trim()
    if (!text || !n.parentElement || !visible(n.parentElement)) continue
    if (n.parentElement.closest('svg, script, style, noscript')) continue
    texts.push({ text: short(text), family: fam(n.parentElement), size: parseFloat(getComputedStyle(n.parentElement).fontSize) })
  }

  const label = el => short(el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || '')
  const controls = []
  for (const el of document.querySelectorAll('[role=button], button, a[href], [role=link], [role=tab], [role=switch], [role=checkbox], [role=radio]')) {
    if (!visible(el) || el.parentElement?.closest('[role=button], button, a[href], [role=link]')) continue
    const b = el.getBoundingClientRect()
    // A link inside running text: its box is the words, by design.
    const inline = getComputedStyle(el).display === 'inline' || !!el.closest('p')
    // What it looks like: the control itself, or the drawn control inside a 44-pt touchable (#386).
    const filled = [el, el.firstElementChild].find(x => x && getComputedStyle(x).backgroundColor !== 'rgba(0, 0, 0, 0)')
    const fb = filled?.getBoundingClientRect()
    const fill = filled ? { bg: getComputedStyle(filled).backgroundColor, h: Math.round(fb.height), radius: parseFloat(getComputedStyle(filled).borderTopLeftRadius) || 0 } : null
    // A choice (tab, radio, a picked tile) is filled to show it is picked, and a disabled one
    // (a pinned player) to show it is held: neither asks for a tap.
    const choice = /^(tab|radio|checkbox|switch)$/.test(el.getAttribute('role') || '') || ['aria-selected', 'aria-checked', 'aria-pressed'].some(a => el.hasAttribute(a)) || el.getAttribute('aria-disabled') === 'true'
    // The drawn pill (#798): filled or outlined, round ends, as tall as it looks (border included).
    const drawn = [el, el.firstElementChild].find(x => {
      if (!x) return false
      const s = getComputedStyle(x), r = x.getBoundingClientRect()
      const painted = s.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(s.borderTopWidth) > 0
      return painted && r.height > 0 && (parseFloat(s.borderTopLeftRadius) || 0) >= r.height / 2 - 1
    })
    const db = drawn?.getBoundingClientRect()
    const pill = db ? { top: Math.round(db.top), left: Math.round(db.left), right: Math.round(db.right), h: Math.round(db.height * 10) / 10 } : null
    controls.push({ label: label(el), w: Math.round(b.width), h: Math.round(b.height), inline, fill, choice, pill })
  }
  const backs = controls.filter(c => /^(back|go back|back to )/i.test(c.label))

  const nativeTitles = [...document.querySelectorAll('[role=heading][aria-level="1"]')]
    .filter(el => visible(el) && !el.closest('[data-testid=screen-title]'))
    .map(el => ({ text: short(el.textContent), size: parseFloat(getComputedStyle(el).fontSize), family: fam(el) }))

  // Cards (#377 card-overflow): a control laid over a card (absolutely placed, in the card or
  // beside it in the same wrapper) must draw inside it, and text inside a card must fit its box.
  const cardOverflows = []
  for (const card of document.querySelectorAll('[data-testid$="-card"], [data-testid="event-card"]')) {
    if (!visible(card)) continue
    const c = card.getBoundingClientRect()
    // The card's wrapper and the feed item around it (the ⋯ menu is laid over it from there).
    const scope = card.parentElement?.parentElement ?? card.parentElement ?? card
    const overlays = []
    for (const el of scope.querySelectorAll('[role=button], button, a[href]')) {
      if (el === card || card.contains(el) && getComputedStyle(el).position !== 'absolute') continue
      if (!card.contains(el) && getComputedStyle(el).position !== 'absolute') continue
      if (!visible(el)) continue
      // What it draws: its filled child when it is a bigger touchable around a smaller control.
      const drawn = [el.firstElementChild, el].find(x => x && getComputedStyle(x).backgroundColor !== 'rgba(0, 0, 0, 0)') ?? el
      const b = drawn.getBoundingClientRect()
      // Laid over the card: it must sit inside, clear of the edge and its border (4 px).
      const inset = card.contains(el) ? -1 : 4
      // Only what is laid over this card (another card in the same list is not this one's).
      if (!card.contains(el) && (b.bottom <= c.top || b.top >= c.bottom || b.right <= c.left || b.left >= c.right)) continue
      if (b.left < c.left + inset || b.right > c.right - inset || b.top < c.top + inset || b.bottom > c.bottom - inset) cardOverflows.push(`"${label(el)}" on or past the card's edge`)
      if (getComputedStyle(el).position === 'absolute') overlays.push({ el, b })
    }
    // Two controls laid over the same card must not cover each other (the ⋯ menu and Share did).
    for (let i = 0; i < overlays.length; i++) for (let j = i + 1; j < overlays.length; j++) {
      const a = overlays[i].b, d = overlays[j].b
      if (a.left < d.right && d.left < a.right && a.top < d.bottom && d.top < a.bottom) cardOverflows.push(`"${label(overlays[i].el)}" covers "${label(overlays[j].el)}"`)
    }
    for (const el of card.querySelectorAll('*')) {
      if (el.children.length || !el.textContent.trim() || !visible(el)) continue
      const t = el.getBoundingClientRect()
      const p = el.parentElement?.getBoundingClientRect()
      const spills = el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow !== 'ellipsis'
      const outside = p && (t.left < p.left - 1 || t.right > p.right + 1)
      if (spills || outside) cardOverflows.push(`"${short(el.textContent)}" wider than its box`)
    }
  }

  // Outlined boxes (#443 card-outline): a 1 px solid border on all sides and no shadow. Inputs are fields, not cards.
  const outlined = []
  for (const el of document.querySelectorAll('div, a, button')) {
    const s = getComputedStyle(el)
    if (s.borderTopWidth !== '1px' || s.borderTopStyle !== 'solid' || s.boxShadow !== 'none') continue
    if (s.borderBottomWidth !== '1px' || s.borderLeftWidth !== '1px' || s.borderRightWidth !== '1px') continue
    if (el.querySelector(':scope > input, :scope > textarea') || el.closest('[role=textbox]') || !visible(el)) continue
    const b = el.getBoundingClientRect()
    // A field or a choice is drawn outlined on purpose (#626): a box holding a select or input (the web
    // time picker), a control that opens a picker (aria-haspopup: the location search), and an option
    // the player picks (radio, checkbox, aria-checked). Marked so judge() leaves it out.
    const field = !!el.querySelector('select, input, textarea') || el.matches('[aria-haspopup]')
      || el.matches('[role=radio], [role=checkbox], [role=switch], [aria-checked]')
    outlined.push({ field, label: short(el.innerText || el.getAttribute('aria-label') || ''), color: s.borderTopColor, radius: parseFloat(s.borderTopLeftRadius) || 0, w: Math.round(b.width), h: Math.round(b.height) })
  }

  // Page gutter (#626): text or a control whose box starts between 2 and 22 px from the window's
  // left edge (the gutter is 24). Full-bleed things start at 0; fixed and sticky bars, sheets and
  // dialogs, and rows that scroll sideways keep their own spacing, so they are left out.
  const gutters = []
  const outOfFlow = el => {
    // A full-bleed cover keeps its own padding, a chat room its own bubble edges (Messenger-like),
    // a Back control its 44-pt touchable around a smaller chevron (whatever its label: Make teams'
    // "Pins"), and the chat composer its bar's spacing (a bottom bar, fixed on phones).
    if (el.closest('[data-testid="event-hero"], [data-testid="chat-swipe-area"], [data-testid="screen-header-back"], [data-testid="chat-composer"]')) return true
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a)
      if (cs.position === 'fixed' || cs.position === 'sticky') return true
      if (a.getAttribute('role') === 'dialog' || a.getAttribute('aria-modal') === 'true') return true
      if (/(auto|scroll)/.test(cs.overflowX) && a.scrollWidth > a.clientWidth + 1) return true
    }
    return false
  }
  const gutterSeen = new Set()
  const gutterCheck = (b, el, text) => {
    if (!text || /^(back|go back|back to )/i.test(text) || /^(ionicons|material|fontawesome|feather|entypo|antdesign|octicons)/i.test(fam(el))) return
    if (b.width < 2 || b.height < 2 || b.top > innerHeight * 2 || b.bottom < 0) return
    const x = Math.round(b.left)
    if (x < 2 || x > 22 || outOfFlow(el)) return
    const key = `${text}|${x}`
    if (gutterSeen.has(key)) return
    gutterSeen.add(key)
    gutters.push({ label: text, x })
  }
  for (const n of (() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let t = w.nextNode(); t; t = w.nextNode()) out.push(t); return out })()) {
    const text = n.textContent.trim()
    if (!text || !n.parentElement || !visible(n.parentElement) || n.parentElement.closest('svg, script, style, noscript')) continue
    const range = document.createRange()
    range.selectNodeContents(n)
    const r = range.getBoundingClientRect()
    if (r.width < 2) continue
    gutterCheck(r, n.parentElement, short(text))
  }
  for (const el of document.querySelectorAll('[role=button], button, a[href], input, textarea')) {
    if (visible(el)) gutterCheck(el.getBoundingClientRect(), el, label(el) || el.tagName.toLowerCase())
  }

  // Text fields on screen and their computed size (#641: under 16 px zooms iPhone Safari).
  const fields = []
  for (const el of document.querySelectorAll('input, textarea, [contenteditable="true"]')) {
    if (el instanceof HTMLInputElement && /^(checkbox|radio|range|hidden|button|submit|file|color)$/i.test(el.type)) continue
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight * 3) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue
    const label = (el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('data-testid') || el.tagName).slice(0, 40)
    // The outline it draws when focused (field-focus-box): focus it, read, put focus back.
    const before = document.activeElement
    el.focus({ preventScroll: true })
    const fs = getComputedStyle(el)
    const focusBox = document.activeElement === el && fs.outlineStyle !== 'none' && parseFloat(fs.outlineWidth) > 0
    el.blur()
    if (before && before !== document.body && typeof before.focus === 'function') before.focus({ preventScroll: true })
    fields.push({ label, size: Math.round(parseFloat(cs.fontSize) * 10) / 10, focusBox })
  }
  // Field labels (#708 form-label): the label of each field on screen is the nearest short text above it
  // in its card or block. It is right when it is FormField's label (data-testid form-field-label) or
  // drawn exactly like it. Only judged on screens marked `form`.
  const sig = el => { const cs = getComputedStyle(el); return [cs.fontFamily, cs.fontSize, cs.fontWeight, cs.letterSpacing, cs.textTransform, cs.color].join('|') }
  const ref = [...document.querySelectorAll('[data-testid="form-field-label"]')].find(visible)
  const refSig = ref ? sig(ref) : null
  const formLabels = []
  const labelSeen = new Set()
  for (const field of document.querySelectorAll('input, textarea, [aria-haspopup]')) {
    if (field instanceof HTMLInputElement && /^(checkbox|radio|range|hidden|button|submit|file|color)$/i.test(field.type)) continue
    if (!visible(field) || field.closest('[role=dialog], [aria-modal=true]')) continue
    // Inside a field card (FormField's: 20 px corners and the card shadow), the card's first text is its
    // label, whatever smaller controls sit between it and this field (the bring list's toggles).
    let card = null
    for (let a = field.parentElement, depth = 0; a && depth < 7 && !card; a = a.parentElement, depth++) {
      const cs = getComputedStyle(a)
      if (cs.borderTopLeftRadius === '20px' && cs.boxShadow !== 'none') card = a
    }
    if (card) {
      // Its first text, even when scrolled out of view above the field (the field itself is on screen).
      const first = [...card.querySelectorAll('div, span')].find(el => !el.children.length && el.textContent.trim())
      if (first && !labelSeen.has(first)) {
        labelSeen.add(first)
        const cs = getComputedStyle(first)
        const ok = !!first.closest('[data-testid="form-field-label"]') || (refSig !== null && sig(first) === refSig)
        formLabels.push({ text: short(first.textContent), size: parseFloat(cs.fontSize), weight: cs.fontWeight, spacing: cs.letterSpacing, transform: cs.textTransform, ok })
      }
      continue
    }
    let found = null
    for (let a = field.parentElement, depth = 0; a && depth < 5 && !found; a = a.parentElement, depth++) {
      const leaves = [...a.querySelectorAll('div, span')].filter(el => !el.children.length && el.textContent.trim()
        && (el.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING) && !field.contains(el) && visible(el))
      const near = leaves.reverse().find(el => el.textContent.trim().length <= 40 && parseFloat(getComputedStyle(el).fontSize) <= 13.5)
      if (near) found = near
    }
    if (!found || labelSeen.has(found)) continue
    labelSeen.add(found)
    const cs = getComputedStyle(found)
    const ok = !!found.closest('[data-testid="form-field-label"]') || (refSig !== null && sig(found) === refSig)
    formLabels.push({ text: short(found.textContent), size: parseFloat(cs.fontSize), weight: cs.fontWeight, spacing: cs.letterSpacing, transform: cs.textTransform, ok })
  }
  return { texts, controls, backs, nativeTitles, cardOverflows, outlined, gutters, fields, formLabels, docWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth }
}
