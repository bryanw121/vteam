#!/usr/bin/env node
/**
 * What was on the iPhone simulator's screen when a Maestro flow failed, as text
 * the job log can show (the Android run's describe-screen.js, for iOS). The
 * screenshot and summary only live in the artifact and the job page, which
 * can't be read from a phone or a cloud session (Dec 4 2026: the sign-in flow
 * failed on iOS and nothing in the log said what was showing).
 *
 *   maestro --device <udid> hierarchy | node e2e/ios/describe-screen.js "heading"
 *
 * Reads Maestro's view hierarchy (JSON, possibly after log lines) on stdin and
 * prints the visible texts, accessibility labels and ids, one per line.
 */
'use strict'

function describe(raw) {
  const start = raw.indexOf('{')
  if (start < 0) return ['- (no view hierarchy)']
  let root
  try { root = JSON.parse(raw.slice(start)) } catch { return ['- (view hierarchy was not JSON)'] }
  const texts = new Set()
  const ids = new Set()
  const walk = node => {
    const a = (node && node.attributes) || {}
    for (const k of ['text', 'accessibilityText', 'hintText']) {
      const v = (a[k] || '').trim()
      if (v) texts.add(v.replace(/\s+/g, ' ').slice(0, 80))
    }
    const id = (a['resource-id'] || a.identifier || '').trim()
    if (id) ids.add(id)
    for (const c of (node && node.children) || []) walk(c)
  }
  walk(root)
  return [
    ...[...texts].slice(0, 60).map(t => `- text: ${t}`),
    ...[...ids].slice(0, 60).map(i => `- id: \`${i}\``),
  ]
}

module.exports = { describe }

if (require.main === module) {
  const heading = process.argv[2] || 'Screen when the flow failed'
  const raw = require('fs').readFileSync(0, 'utf8')
  console.log(`#### ${heading}`)
  console.log(describe(raw).join('\n'))
}
