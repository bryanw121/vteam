#!/usr/bin/env node
/**
 * Vercel's Ignored Build Step (vercel.json ignoreCommand). Exit 0 skips the build, 1 builds.
 *
 * - Previews build only for the `beta` branch (the beta site), as before.
 * - Production and the beta site skip a build when no file since the last deployed commit can
 *   change the site (scripts/change-paths.mjs needsWebBuild). On Dec 6 2026 test and CI merges,
 *   each building production and the beta site, used up Vercel's 100 deploys a day.
 * Anything it can't tell (no previous commit, a shallow clone without it) builds.
 * production-watch.mjs accepts a site that is behind main only by such commits.
 */
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { needsWebBuild } from './change-paths.mjs'

/** Pure: build or skip, and why. `files` is null when the diff couldn't be read. */
export function decide({ env, ref, previousSha, files }) {
  if (env === 'preview' && ref !== 'beta') return { build: false, why: `preview of ${ref}: only production and beta build` }
  if (!previousSha) return { build: true, why: 'no previous deployment to compare with' }
  if (files === null) return { build: true, why: `couldn't read the changes since ${previousSha.slice(0, 7)}` }
  if (!needsWebBuild(files)) return { build: false, why: `nothing since ${previousSha.slice(0, 7)} changes the site (${files.length} file(s): tests, CI, docs, database)` }
  return { build: true, why: 'the site changed' }
}

function changedSince(sha) {
  try {
    try { execFileSync('git', ['cat-file', '-e', `${sha}^{commit}`], { stdio: 'ignore' }) } catch {
      execFileSync('git', ['fetch', '--quiet', '--depth=100', 'origin', sha], { stdio: 'ignore' })
    }
    return execFileSync('git', ['diff', '--name-only', sha, 'HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean)
  } catch {
    return null
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const env = process.env.VERCEL_ENV
  const ref = process.env.VERCEL_GIT_COMMIT_REF
  const previousSha = process.env.VERCEL_GIT_PREVIOUS_SHA || null
  const d = decide({ env, ref, previousSha, files: previousSha ? changedSince(previousSha) : null })
  console.log(`${d.build ? 'Building' : 'Skipping the build'}: ${d.why}.`)
  process.exit(d.build ? 1 : 0)
}
