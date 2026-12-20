/**
 * The rules behind scripts/shots/text-fit-flow.mjs (#605): at every text size, on every screen,
 * no words are cut off and no text runs outside its box or its card. Pure apart from
 * `MEASURE_TEXT_FIT` (runs in the page), so `textFit.test.mjs` checks them without a browser.
 * Counts are kept per screen → "<viewport>@<text size>" → rule in text-fit-baseline.json, which
 * only shrinks (baselineFrom / diffBaseline are shared with the UI consistency check).
 */

/** Rule → what it checks and how to fix a finding (the job summary prints it). */
export const TEXT_FIT_RULES = {
  'text-clamped': 'Text cut short with "…" (numberOfLines). Let titles, venues, prices and button labels wrap; only previews that offer "More" keep a clamp.',
  'text-spill': 'Text wider or taller than its own box, cut off by a box that hides overflow, or running outside its card. Use minHeight instead of a fixed height, and let the row wrap (flexWrap) instead of squeezing.',
  'text-covered': 'Text with a separate button or link in the same flow drawn over it (layers placed over others on purpose, like a footer, a sheet or the ⋯ on a card, are not counted) (Dec 7 2026: at Extra large the feed card squeezed the place into a sliver and Join covered it). Let the row wrap so the button drops underneath.',
  'svg-text-cut': 'A label inside a chart or drawing (SVG text) that runs past its <svg>, which clips it (Dec 13 2026: the Cheers chart showed "ssing" and "Servi" at every width). Pull the labels in, anchor them toward the middle, or give the drawing room for them.',
  'word-broken': 'A word split in the middle over two lines ("Messag/es": Dec 19 2026, in Notifications at Largest on a 320-px phone). Give the words more room: let what sits beside them drop underneath (useWrappingRow), or cap a big heading (maxFontSizeMultiplier). Emails, links and codes may split.',
  'text-overlap': 'Words drawn over other words (Dec 19 2026: Free / Squarespace / Venmo in the host form at Largest). Let the choices wrap or stack.',
  'text-off-tile': 'Words that leave the filled or outlined tile they are in, which has no shadow so text-spill does not see it (Dec 19 2026: Calendar and Directions on the game page at Largest). Let the tiles wrap, or the words.',
  'text-at-edge': 'Words cut by the round corner of their tile, or touching its side (Dec 19 2026: "Purple: 2 wins in a row" in its round pill, and Undo and Rules on their buttons, on the court card at Largest). Give a pill that can wrap a smaller radius and more padding, and let buttons in a row wrap.',
  'off-screen': 'Words or a button past the side of a page that does not scroll sideways, so nobody can reach them (Dec 19 2026: the ⋯ beside Directions at Largest). Let the row wrap.',
  'page-overflow': 'The page scrolls sideways (wider than the window) at this text size.',
}

/**
 * Previews that keep their "…" on purpose, by the testID on the text itself: the rest of a chat's
 * last message is one tap away, and a long host note has "More" under it. Nothing else is skipped.
 */
export const KEPT_PREVIEWS = ['conversation-preview', 'event-note']

/** The viewports the check opens: the 320-px phone, a 390-px phone and desktop (capture.mjs VIEWPORTS). */
export const TEXT_FIT_VIEWPORTS = ['small', 'mobile', 'desktop']

/** The ids of TEXT_SIZE_OPTIONS in constants/textSize.ts, in order, so a new size is checked automatically. */
export function textSizesFrom(source) {
  const at = source.indexOf('TEXT_SIZE_OPTIONS')
  if (at < 0) throw new Error('constants/textSize.ts: no TEXT_SIZE_OPTIONS')
  // From the array itself (after "= ["), not the type's "[]".
  const open = source.indexOf('= [', at)
  const block = source.slice(open, source.indexOf('\n]', open) < 0 ? source.indexOf(']', open + 3) : source.indexOf('\n]', open))
  const ids = [...block.matchAll(/\bid:\s*'([^']+)'/g)].map(m => m[1])
  if (!ids.length) throw new Error('constants/textSize.ts: no ids in TEXT_SIZE_OPTIONS')
  return ids
}

/** "small@xlarge": the baseline's viewport key, so the shared baseline helpers work unchanged. */
export const variantKey = (viewport, textSize) => `${viewport}@${textSize}`

/**
 * Counts per rule for one measured screen. Each distinct text counts once per rule (the same
 * clamped venue on ten cards is one finding), so a screen that draws a few more rows on a slower
 * runner keeps its count.
 */
export function judgeTextFit(m) {
  const counts = {}
  const examples = {}
  const seen = new Set()
  // Keyed by the text alone: how far it spills can differ by a pixel between runs.
  const add = (rule, example, key = `${rule}|${example}`) => {
    if (seen.has(key)) return
    seen.add(key)
    counts[rule] = (counts[rule] ?? 0) + 1
    const list = (examples[rule] ??= [])
    if (list.length < 3) list.push(example)
  }
  for (const t of m.clamped ?? []) if (!KEPT_PREVIEWS.includes(t.id)) add('text-clamped', `"${t.text}"`)
  for (const t of m.spills ?? []) add('text-spill', `"${t.text}" ${t.how}`, `text-spill|${t.text}`)
  for (const t of m.svgCut ?? []) add('svg-text-cut', `"${t.text}" past its drawing by ${t.by}px`, `svg-text-cut|${t.text}`)
  for (const t of m.covered ?? []) add('text-covered', `"${t.text}" under "${t.by}"`, `text-covered|${t.text}`)
  for (const t of m.broken ?? []) add('word-broken', `"${t.word}" in "${t.text}"`, `word-broken|${t.word}`)
  // Either of the two may come first on the page: one finding per pair.
  for (const t of m.overlaps ?? []) add('text-overlap', `"${t.text}" over "${t.by}"`, `text-overlap|${[t.text, t.by].sort().join('|')}`)
  for (const t of m.offTile ?? []) add('text-off-tile', `"${t.text}" outside its tile by ${t.how}`, `text-off-tile|${t.text}`)
  for (const t of m.atEdge ?? []) add('text-at-edge', `"${t.text}" ${t.how}`, `text-at-edge|${t.text}`)
  for (const t of m.offScreen ?? []) add('off-screen', `"${t.text}" off the side by ${t.by}px`, `off-screen|${t.text}`)
  if (m.docWidth > m.viewportWidth + 1) add('page-overflow', `${m.docWidth}px wide at ${m.viewportWidth}`)
  return { counts, examples }
}

export function renderTextFitMarkdown({ results, diff, skipped = [], sizes }) {
  const lines = []
  const ok = !diff.failures.length && !diff.slack
  lines.push(`## ${ok ? '✅' : '❌'} Text size: ${diff.failures.length ? `${diff.failures.length} new finding(s)` : diff.slack ? 'the baseline allows more than this build has' : 'nothing new beyond the baseline'}`)
  lines.push('', `${diff.judged} screen × viewport × text size combinations (${sizes.join(', ')}) judged against \`scripts/shots/text-fit-baseline.json\` (#605).`)
  if (diff.failures.length) {
    lines.push('', '### New', '', '| Rule | Screen | Viewport @ size | Count (baseline) | Examples |', '| --- | --- | --- | --- | --- |')
    for (const f of diff.failures) lines.push(`| ${f.rule} | ${f.screen} | ${f.viewport} | ${f.count} (${f.base}) | ${f.examples.join('; ').replace(/\|/g, '\\|')} |`)
    lines.push('', 'What each rule wants:', '', ...[...new Set(diff.failures.map(f => f.rule))].map(r => `- **${r}**: ${TEXT_FIT_RULES[r]}`))
  }
  if (diff.improved.length) {
    lines.push('', `### Fewer than the baseline (${diff.improved.length}): run \`npm run text:baseline\` and commit the smaller baseline`, '')
    if (diff.slack) lines.push('This fails in CI (#528): bank the fix in this PR. Copy `text-fit-baseline.next.json` from this run\'s artifact (`text-fit/`) to `scripts/shots/text-fit-baseline.json`.', '')
    for (const i of diff.improved.slice(0, 30)) lines.push(`- ${i.screen} (${i.viewport}) ${i.rule}: ${i.base} → ${i.count}`)
  }
  const t = {}
  for (const r of results) for (const [rule, n] of Object.entries(r.counts)) t[`${rule}|${r.viewport.split('@')[1]}`] = (t[`${rule}|${r.viewport.split('@')[1]}`] ?? 0) + n
  lines.push('', '### Totals on this build', '', `| Rule | ${sizes.join(' | ')} |`, `| --- |${sizes.map(() => ' --- |').join('')}`)
  for (const rule of Object.keys(TEXT_FIT_RULES)) lines.push(`| ${rule} | ${sizes.map(s => t[`${rule}|${s}`] ?? 0).join(' | ')} |`)
  if (skipped.length) lines.push('', `Not judged (the screen didn't load): ${skipped.join(', ')}`)
  return lines.join('\n') + '\n'
}

/**
 * Runs in the page (Playwright `evaluate`). Looks at every element that holds text directly,
 * down the whole page (not only the first screenful), skipping hidden ones and icon glyphs.
 */
export const MEASURE_TEXT_FIT = () => {
  const ICON = /^(ionicons|material|fontawesome|feather|entypo|antdesign|octicons)/i
  const shown = el => {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false
    }
    const b = el.getBoundingClientRect()
    return b.width > 0 && b.height > 0
  }
  const short = s => s.replace(/\s+/g, ' ').trim().slice(0, 40)
  const scrolls = v => v === 'auto' || v === 'scroll'
  const hides = v => v === 'hidden' || v === 'clip'
  const owners = new Set()
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement
    if (!n.textContent.trim() || !el || el.closest('svg, script, style, noscript, [aria-hidden="true"]')) continue
    owners.add(el)
  }
  const clamped = []
  const spills = []
  const covered = []
  const broken = []
  const overlaps = []
  const offTile = []
  const atEdge = []
  const offScreen = []
  const drawn = []
  // Buttons and links, to find text one of them is drawn over.
  // A rectangle cut to what the element's clipping ancestors (scroll areas, overflow hidden) show.
  const clipTo = (node, r) => {
    let { left, top, right, bottom } = r
    for (let a = node.parentElement; a && a !== document.body; a = a.parentElement) {
      const as = getComputedStyle(a)
      if (as.overflowX === 'visible' && as.overflowY === 'visible') continue
      const b = a.getBoundingClientRect()
      left = Math.max(left, b.left); top = Math.max(top, b.top); right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom)
    }
    return right - left > 0 && bottom - top > 0 ? { left, top, right, bottom } : null
  }
  // Layers laid over others on purpose (a footer over the scrolling page, a sheet, the ⋯ on a
  // card): either side positioned out of the flow below the two's common ancestor. What the rule
  // is for is two parts of one row running into each other.
  const floatsOver = (a, b) => {
    let common = a.parentElement
    while (common && !common.contains(b)) common = common.parentElement
    const outOfFlow = node => { for (let e = node; e && e !== common; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'absolute' || p === 'fixed' || p === 'sticky') return true } return false }
    return outOfFlow(a) || outOfFlow(b)
  }
  // Bars that stay put (the tab bar, sticky day headers) float over scrolling content by design.
  const pinned = el => { for (let e = el; e; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return true } return false }
  const controls = [...document.querySelectorAll('[role=button], button, a[href], [role=link]')]
    // Links inside running text wrap with it: their box spans lines without covering anything.
    .filter(c => shown(c) && !pinned(c) && !getComputedStyle(c).display.startsWith('inline'))
    .map(c => {
      // The drawn part: a 44-pt touch area is padding around a smaller control (hitSquare / hitV),
      // invisible, and may reach over its neighbours without covering anything.
      const b = c.getBoundingClientRect()
      const cs = getComputedStyle(c)
      const px = v => parseFloat(v) || 0
      const box = { left: b.left + px(cs.paddingLeft), top: b.top + px(cs.paddingTop), right: b.right - px(cs.paddingRight), bottom: b.bottom - px(cs.paddingBottom) }
      return { el: c, box, label: short(c.getAttribute('aria-label') || c.innerText || '').slice(0, 24) }
    })
  // How far a box runs past the side of the page it is in: a page that scrolls only up and down
  // hides what is past its sides, with no way to reach it. Inside a row that scrolls sideways: 0.
  const pastSide = (node, r) => {
    for (let a = node.parentElement; a && a !== document.body; a = a.parentElement) {
      const as = getComputedStyle(a)
      if (scrolls(as.overflowX)) return 0
      if (!scrolls(as.overflowY)) continue
      const b = a.getBoundingClientRect()
      return Math.round(Math.max(b.left - r.left, r.right - b.right))
    }
    // The page itself. Something wholly outside it is parked there on purpose (a closed drawer).
    return r.left < innerWidth && r.right > 0 ? Math.round(Math.max(-r.left, r.right - innerWidth)) : 0
  }
  for (const c of controls) { const by = pastSide(c.el, c.box); if (by > 1) offScreen.push({ text: c.label, by }) }
  const filled = as => as.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(as.backgroundColor) || parseFloat(as.borderTopWidth) > 0
  // Words against the edge of the tile they are in: past the curve of a round corner, or within
  // 2 px of a side. A font's box is taller than its letters, so a fifth comes off the top and
  // bottom before a corner is judged.
  const edge = (tile, as, words) => {
    const b = tile.getBoundingClientRect()
    const most = Math.min(b.width, b.height) / 2
    const round = v => Math.min(/%/.test(v) ? most * parseFloat(v) / 50 : parseFloat(v) || 0, most)
    const corners = [
      [round(as.borderTopLeftRadius), 1, 1], [round(as.borderTopRightRadius), -1, 1],
      [round(as.borderBottomLeftRadius), 1, -1], [round(as.borderBottomRightRadius), -1, -1],
    ]
    let cut = 0
    let near = Infinity
    for (const w of words) {
      near = Math.min(near, w.left - b.left, b.right - w.right)
      const trim = w.height / 5
      for (const [r, dx, dy] of corners) {
        // How far the word's corner is from the centre of the curve, along both sides.
        const x = r - (dx > 0 ? w.left - b.left : b.right - w.right)
        const y = r - (dy > 0 ? w.top + trim - b.top : b.bottom - (w.bottom - trim))
        if (x > 0 && y > 0) cut = Math.max(cut, Math.hypot(x, y) - r)
      }
    }
    if (cut > 0.5) return `cut by its tile's round corner (${Math.ceil(cut)}px)`
    return near < 2 ? 'touching the side of its tile' : ''
  }
  // The sum of every text's font size: the flow checks it changes when the size does.
  let fontSum = 0
  for (const el of owners) {
    if (!shown(el)) continue
    const s = getComputedStyle(el)
    if (ICON.test(s.fontFamily.replace(/["']/g, ''))) continue
    fontSum += parseFloat(s.fontSize) || 0
    const text = short(el.innerText || el.textContent || '')
    if (!text) continue
    const box = el.getBoundingClientRect()
    const fontSize = parseFloat(s.fontSize) || 16
    // Horizontal: words past the edge. Vertical: a font's glyph box is often taller than a tight
    // line height without anything being cut, so only a third of the font size or more counts.
    const slackY = Math.max(2, fontSize / 3)
    const over = (outer, inner) => {
      const x = Math.max(inner.right - outer.right, outer.left - inner.left)
      const y = Math.max(inner.bottom - outer.bottom, outer.top - inner.top)
      return x > 1 ? `${Math.round(x)}px wide` : y > slackY ? `${Math.round(y)}px tall` : ''
    }
    const isClamped = s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none')
    if (isClamped) {
      const cutX = el.scrollWidth - el.clientWidth
      const cutY = el.scrollHeight - el.clientHeight
      if (cutX > 1 || cutY > slackY) clamped.push({ text, id: el.getAttribute('data-testid') })
      continue
    }
    // Where the words themselves are drawn, which can run past the box that holds them. Word by
    // word: a space at the end of a wrapped line hangs past the box without anything being cut.
    const ink = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    const words = []
    const lettered = []
    const range = document.createRange()
    let split = ''
    for (const node of el.childNodes) {
      if (node.nodeType !== 3) continue
      for (const w of node.textContent.matchAll(/\S+/g)) {
        range.setStart(node, w.index)
        range.setEnd(node, w.index + w[0].length)
        for (const r of range.getClientRects()) {
          if (!r.width || !r.height) continue
          words.push(r)
          // A lone symbol ("+", "−") is far smaller than its box: no corner cuts it.
          if (/[\p{L}\p{N}]/u.test(w[0])) lettered.push(r)
          ink.left = Math.min(ink.left, r.left); ink.top = Math.min(ink.top, r.top)
          ink.right = Math.max(ink.right, r.right); ink.bottom = Math.max(ink.bottom, r.bottom)
        }
        // A word's letters on two lines. Breaking after a hyphen or a slash is fine, and an
        // email, a link or a code (digits) has no better place to break.
        if (split || /[@\d_]|:\/\/|\.\w/.test(w[0])) continue
        for (const part of w[0].matchAll(/[\p{L}'’]{2,}/gu)) {
          range.setStart(node, w.index + part.index)
          range.setEnd(node, w.index + part.index + part[0].length)
          const tops = [...range.getClientRects()].filter(r => r.width && r.height).map(r => r.top)
          if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > fontSize / 2) { split = part[0]; break }
        }
      }
    }
    if (!(ink.right > ink.left)) continue
    if (split) broken.push({ word: split, text })
    const visible = words.map(w => clipTo(el, w)).filter(Boolean)
    if (visible.length && !pinned(el)) drawn.push({ el, text, words: visible })
    const side = pastSide(el, ink)
    if (side > 1) offScreen.push({ text, by: side })
    // The tile the words sit in: the nearest filled or outlined box with round corners.
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const as = getComputedStyle(a)
      if (scrolls(as.overflowX) || scrolls(as.overflowY)) break
      if (parseFloat(as.borderTopLeftRadius) < 8 || !filled(as)) continue
      // A box with a shadow is a card: text-spill covers it.
      const how = as.boxShadow === 'none' ? over(a.getBoundingClientRect(), ink) : ''
      const tight = how ? '' : edge(a, as, lettered)
      if (how) offTile.push({ text, how })
      else if (tight) atEdge.push({ text, how: tight })
      break
    }
    const own = !scrolls(s.overflowX) && !scrolls(s.overflowY) ? over(box, ink) : ''
    if (own) { spills.push({ text, how: `past its box by ${own}` }); continue }
    // A separate control over the words (not the one the text is in, nor one inside the text).
    // Word by word, each clipped to what its scroll areas and clipping boxes show: words
    // scrolled out of view, and a sentence's other lines beside a link in it, aren't covered.
    const hit = !pinned(el) && controls.find(c => {
      if (c.el.contains(el) || el.contains(c.el)) return false
      if (floatsOver(el, c.el)) return false
      const cb = clipTo(c.el, c.box)
      return cb && visible.some(w => Math.min(w.right, cb.right) - Math.max(w.left, cb.left) > 2 && Math.min(w.bottom, cb.bottom) - Math.max(w.top, cb.top) > 2)
    })
    if (hit) { covered.push({ text, by: hit.label }); continue }
    // A box further up that hides overflow and cuts the words off, or a card they leave.
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const as = getComputedStyle(a)
      if (scrolls(as.overflowX) || scrolls(as.overflowY)) break
      const ab = a.getBoundingClientRect()
      const cut = (hides(as.overflowX) || hides(as.overflowY)) ? over(ab, ink) : ''
      if (cut) { spills.push({ text, how: `cut off by its container (${cut})` }); break }
      const card = as.boxShadow !== 'none' && parseFloat(as.borderTopLeftRadius) >= 8
      if (card) { const out = over(ab, ink); if (out) spills.push({ text, how: `outside its card by ${out}` }); break }
    }
  }
  // Words over words. Line boxes of neighbouring lines touch, so only an overlap of 40% of the
  // smaller one's height counts; layers placed over others on purpose don't (floatsOver).
  for (let i = 0; i < drawn.length; i++) {
    for (let j = i + 1; j < drawn.length; j++) {
      const a = drawn[i], b = drawn[j]
      const meet = a.words.some(w => b.words.some(v => Math.min(w.right, v.right) - Math.max(w.left, v.left) > 2
        && Math.min(w.bottom, v.bottom) - Math.max(w.top, v.top) > 0.4 * Math.min(w.bottom - w.top, v.bottom - v.top)))
      if (!meet || a.el.contains(b.el) || b.el.contains(a.el) || floatsOver(a.el, b.el)) continue
      overlaps.push({ text: a.text, by: b.text })
    }
  }
  // Text drawn inside an <svg> (chart labels): the walk above skips it, and the <svg> box clips
  // whatever runs past it, so a label is measured against its own drawing (#707).
  const svgCut = []
  for (const t of document.querySelectorAll('svg text')) {
    if (!t.textContent.trim() || t.closest('[aria-hidden="true"]') || !shown(t)) continue
    let svg = t.ownerSVGElement
    while (svg && svg.ownerSVGElement) svg = svg.ownerSVGElement
    if (!svg || getComputedStyle(svg).overflow === 'visible') continue
    const b = t.getBoundingClientRect()
    const o = svg.getBoundingClientRect()
    const by = Math.max(o.left - b.left, b.right - o.right, o.top - b.top, b.bottom - o.bottom)
    if (by > 1) svgCut.push({ text: short(t.textContent), by: Math.round(by) })
  }
  return { clamped, spills, covered, broken, overlaps, offTile, atEdge, offScreen, svgCut, fontSum: Math.round(fontSum), docWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth }
}
