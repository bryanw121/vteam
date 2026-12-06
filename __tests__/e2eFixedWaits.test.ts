import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'

/**
 * A fixed sleep (`page.waitForTimeout`) before an assertion passes only when beta happens to be
 * fast. On Dec 6 2026 "compose search returns matching users" slept 1.5 s and then gave the result
 * 5 s, and failed 2 of 18 PR runs on a slow beta. Wait for what the test needs instead
 * (`expect(...).toBeVisible({ timeout })`, `waitForResponse`). The counts below only shrink: lower
 * a file's number when you remove sleeps, and never add a file or raise one.
 */
const FIXED_WAITS: Record<string, number> = {
  'chat.spec.ts': 52,
  'scrollRestore.spec.ts': 5,
  'pull-to-refresh.guest.spec.ts': 2,
  'events.spec.ts': 2,
  'textSize.spec.ts': 1,
  'outsideSession.guest.spec.ts': 1,
  'book.guest.spec.ts': 1,
  'auth.ts': 1,
}

const E2E = join(__dirname, '..', 'e2e')

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? files(join(dir, d.name)) : /\.ts$/.test(d.name) ? [join(dir, d.name)] : [])
}

function counts(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const file of files(E2E)) {
    const n = (readFileSync(file, 'utf8').match(/waitForTimeout\(/g) ?? []).length
    if (n > 0) out[file.slice(E2E.length + 1)] = n
  }
  return out
}

it('e2e adds no fixed sleeps (waitForTimeout); wait for what the test needs', () => {
  const over = Object.entries(counts())
    .filter(([file, n]) => n > (FIXED_WAITS[file] ?? 0))
    .map(([file, n]) => `${file}: ${n} (allowed ${FIXED_WAITS[file] ?? 0})`)
  expect(over).toEqual([])
})

it('the fixed-sleep list is lowered when sleeps are removed', () => {
  const now = counts()
  const stale = Object.entries(FIXED_WAITS)
    .filter(([file, n]) => (now[file] ?? 0) < n)
    .map(([file, n]) => `${file}: allowed ${n}, has ${now[file] ?? 0}: lower it`)
  expect(stale).toEqual([])
})
