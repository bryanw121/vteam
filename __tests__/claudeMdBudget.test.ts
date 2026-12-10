// CLAUDE.md is read on every step of every session, so it holds only the rules every change needs
// (Dec 9 2026: at 213 KB it was 82% of a long session's cost). Area details live in docs/agents/
// and are read when the work touches that area. This keeps it that way: the file stays small, and
// every on-demand file is listed in its index so a session knows when to read it.
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

const ROOT = join(__dirname, '..')
const claude = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8')
const MAX_BYTES = 25 * 1024

test('CLAUDE.md stays under 25 KB (details go in docs/agents/)', () => {
  expect(Buffer.byteLength(claude)).toBeLessThanOrEqual(MAX_BYTES)
})

test('every docs/agents file is listed in CLAUDE.md, and every listed file exists', () => {
  const files = readdirSync(join(ROOT, 'docs/agents')).filter(f => f.endsWith('.md'))
  expect(files.length).toBeGreaterThan(0)
  for (const f of files) expect(claude).toContain(`docs/agents/${f}`)
  for (const [, f] of claude.matchAll(/docs\/agents\/([\w-]+\.md)/g)) expect(files).toContain(f)
})
