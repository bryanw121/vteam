import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'

/**
 * Every report goes through lib/sentry (#785): the web stand-in there skips crawlers, so a
 * module that imported the SDK itself would report crawlers again. Only these may import it.
 */
const ROOT = resolve(__dirname, '..')
const ALLOWED = new Set([
  'lib/sentry.ts',
  'lib/sentry.web.ts',
  // Native only: the web variant (SentryErrorBoundary.web.tsx) reports through lib/sentry.
  'components/SentryErrorBoundary.tsx',
])

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx?$/.test(name) ? [relative(ROOT, p).split('\\').join('/')] : []
  })
}

it('only lib/sentry (and the native error boundary) import the Sentry SDK', () => {
  const offenders = ['app', 'components', 'hooks', 'lib', 'contexts', 'utils', 'constants']
    .flatMap(d => files(join(ROOT, d)))
    .filter(f => !ALLOWED.has(f) && /from\s+['"]@sentry\/|require\(\s*['"]@sentry\/|import\(\s*['"]@sentry\//.test(readFileSync(join(ROOT, f), 'utf8')))
  expect(offenders).toEqual([])
})

it('the web error boundary reports through lib/sentry', () => {
  const src = readFileSync(join(ROOT, 'components/SentryErrorBoundary.web.tsx'), 'utf8')
  expect(src).not.toMatch(/@sentry\//)
})
