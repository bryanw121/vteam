import { readFileSync } from 'fs'
import { join } from 'path'

// Every TestFlight build carries "What to Test" notes from docs/whats-new.md
// (.eas/workflows/testflight.yml, Bryan Dec 7 2026). Testers read them on their phones, so they
// are short, in players' words, and never the developer notes a PR carries.
const notes = readFileSync(join(__dirname, '../docs/whats-new.md'), 'utf8')
const workflow = readFileSync(join(__dirname, '../.eas/workflows/testflight.yml'), 'utf8')

describe('TestFlight "What to Test" notes', () => {
  it('fit App Store Connect (4,000 characters) and say something', () => {
    expect(notes.trim().length).toBeGreaterThan(40)
    expect(notes.length).toBeLessThanOrEqual(4000)
  })
  it('read like a note to players, not a changelog for developers', () => {
    for (const jargon of [/#\d+/, /`/, /\bPR\b/, /\bmigration\b/i, /\bfingerprint\b/i, /\bRPC\b/, /\bpgTAP\b/i, /\bCI\b/, /https?:\/\//]) {
      expect({ jargon: String(jargon), found: jargon.test(notes) }).toEqual({ jargon: String(jargon), found: false })
    }
  })
  it('go with every build the workflow uploads', () => {
    expect(workflow).toMatch(/cat docs\/whats-new\.md/)
    expect(workflow).toMatch(/type: testflight[\s\S]*changelog: \$\{\{ needs\.notes\.outputs\.what_to_test \}\}/)
    expect(workflow).not.toMatch(/external_groups/)
  })
})
