/**
 * Which changed files need the e2e suite on beta, and which need a new web build (Dec 6 2026).
 *
 * That day about ten PRs ran the full suite against beta, a free server, and most of them changed
 * only tests, CI or docs: beta nearly ran out of disk IO, sign-ins timed out, and Vercel hit 100
 * deploys a day. One rule, used by CI's Changes job (e2e), vercel-ignore.mjs and beta-site.yml
 * (web build) and production-watch.mjs (a skipped build isn't a missing deploy).
 *
 * The lists name what is known NOT to matter; anything else counts, so a new folder runs
 * everything until someone adds it here on purpose.
 */

/** Files that never change what the web app does on beta or what e2e exercises. */
const NOT_E2E = [
  /^docs\//,
  /(^|\/)[^/]+\.md$/,
  /^LICENSE$/,
  /^__tests__\//,
  /\.test\.(m?js|tsx?)$/,
  /^supabase\/tests\//,
  /^supabase\/functions\//, // not deployed on beta
  /^e2e\/(android|ios|mobile|integration)\//,
  /^scripts\/shots\//, // the mocked browser checks, which never touch beta
  /^\.eas\//,
  /^eas\.json$/,
  /^\.github\/(?!workflows\/ci\.yml$|actions\/)/, // other workflows; ci.yml and its actions still count
]

/** On top of those, files a web build doesn't read. */
const NOT_WEB_BUILD = [
  ...NOT_E2E,
  /^e2e\//,
  /^playwright\.config\./,
  /^\.github\//,
  /^supabase\/migrations\//, // the database, not the site (the deploy gate waits on them separately)
]

const matchesAny = (file, list) => list.some(re => re.test(file))

/** True when any changed file can change what the e2e suite sees (or the list is unknown). */
export function needsE2E(files) {
  if (!Array.isArray(files) || files.length === 0) return true
  return files.some(f => !matchesAny(f, NOT_E2E))
}

/** True when any changed file can change the web build (or the list is unknown). */
export function needsWebBuild(files) {
  if (!Array.isArray(files) || files.length === 0) return true
  return files.some(f => !matchesAny(f, NOT_WEB_BUILD))
}

// CLI: `git diff --name-only … | node scripts/change-paths.mjs e2e|web` prints true or false.
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const files = readFileSync(0, 'utf8').split('\n').map(s => s.trim()).filter(Boolean)
  console.log(process.argv[2] === 'web' ? needsWebBuild(files) : needsE2E(files))
}
