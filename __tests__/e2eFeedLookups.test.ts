import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'

/**
 * The desktop Events feed shows a busy day's first four games, then "Show N more" (Dec 5 2026:
 * an hourly import added outside sessions to the fixture games' day, and every e2e run that
 * looked for "[e2e …] Open Play" with a bare getByText failed). A test that finds a fixture game
 * by its title goes through expectInFeed / clickInFeed (e2e/feed.ts), which open busy days.
 */
const E2E = join(__dirname, '..', 'e2e')

function specFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? specFiles(join(dir, d.name)) : /\.ts$/.test(d.name) ? [join(dir, d.name)] : [])
}

it('e2e finds fixture games in the feed through expectInFeed or clickInFeed', () => {
  const bare: string[] = []
  for (const file of specFiles(E2E)) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (!/getByText\([A-Z][A-Z0-9_]*_EVENT\)/.test(line)) return
      if (/expectInFeed\(|toHaveCount\(0\)/.test(line)) return
      bare.push(`${file.slice(E2E.length + 1)}:${i + 1}: ${line.trim()}`)
    })
  }
  expect(bare).toEqual([])
})
