#!/usr/bin/env node
/**
 * After a phone update is published: make sure an iPhone build that can run it is on TestFlight,
 * building one only when none exists for its native code.
 *
 * Code-only merges reach phones as over-the-air updates and never build. A build (one of the Expo
 * plan's 15 iPhone builds a month) is made only when the update's runtime version (a fingerprint of
 * the native code) has no finished iOS `production` build yet. This runs on GitHub, so it uses no
 * Expo CI minutes: on Dec 7 2026 Expo's TestFlight workflow spent the free plan's 60 minutes on a
 * fingerprint job for every merge and then failed for 8 hours, the push fix's build included.
 *
 * Dec 5 2026: a build existed on Expo but had never been uploaded, so it also submits each build to
 * TestFlight once (a marker file the workflow keeps in the Actions cache), with the "What to Test"
 * notes from docs/whats-new.md, to the internal group only (never App Review).
 *
 *   node scripts/testflight-reach.mjs <updates.json> [--submitted-dir DIR]
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const INTERNAL_GROUP = 'Team (Expo)'

/** The iOS runtime version from `eas update --json` output (an array of updates, one per platform). */
export function iosRuntime(updates) {
  const list = Array.isArray(updates) ? updates : []
  return list.find(u => u?.platform === 'ios')?.runtimeVersion ?? null
}

/** The newest finished build in `eas build:list --json` output, or null. */
export function newestBuild(builds) {
  const list = (Array.isArray(builds) ? builds : []).filter(b => b?.status === 'FINISHED' || b?.status === 'finished')
  list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  return list[0] ?? null
}

/** What to do for the update's runtime: build (none yet), submit it, or nothing (already sent). */
export function decide(build, alreadySent) {
  if (!build) return 'build'
  return alreadySent ? 'already-sent' : 'submit'
}

/**
 * The `eas submit` arguments: internal group, never App Review. No `--what-to-test`: EAS sends
 * notes only on its Enterprise plan, and asking for them failed every submission (Dec 8 2026).
 * The notes go in the job summary instead (`notesSummary`).
 */
export function submitArgs(buildId) {
  return ['submit', '-p', 'ios', '--id', buildId, '--profile', 'production', '--non-interactive', '--no-wait', '-g', INTERNAL_GROUP]
}

/** TestFlight's What to Test text for this build, from docs/whats-new.md (at most 4,000 characters). */
export function notesSummary(notes) {
  const text = String(notes ?? '').trim().slice(0, 4000)
  return text ? `\n**What to Test** (paste into TestFlight):\n\n${text}\n` : ''
}

/** The `eas build` arguments for a missing build: iOS production, waited for, never auto-submitted. */
export const BUILD_ARGS = ['build', '-p', 'ios', '--profile', 'production', '--non-interactive', '--wait', '--json']

const eas = args => JSON.parse(execFileSync('eas', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 32 << 20 }))
const summary = line => process.env.GITHUB_STEP_SUMMARY && appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n')
const findBuild = runtime => newestBuild(eas(['build:list', '-p', 'ios', '-e', 'production', '--status', 'finished',
  '--runtime-version', runtime, '--limit', '5', '--json', '--non-interactive']))

function main() {
  const [file, flag, dirArg] = process.argv.slice(2)
  const dir = flag === '--submitted-dir' ? dirArg : '.testflight-submitted'
  mkdirSync(dir, { recursive: true }) // the cache save step needs the folder even when nothing was sent
  const runtime = iosRuntime(JSON.parse(readFileSync(file, 'utf8')))
  if (!runtime) { console.log('::warning::No iOS update in the publish output.'); return }
  const short = runtime.slice(0, 10)

  let build = findBuild(runtime)
  if (decide(build, false) === 'build') {
    console.log(`::notice::The native code changed (version ${short}) and has no iPhone build yet: building one.`)
    summary(`\nNative version \`${short}\` had no iPhone build: started one (uses one of the plan's monthly builds).`)
    const out = eas(BUILD_ARGS) // throws, failing the job, when the build fails or the plan has none left
    build = newestBuild(Array.isArray(out) ? out : [out]) ?? findBuild(runtime)
    if (!build) throw new Error(`The iPhone build for ${short} finished but can't be found.`)
  }
  const marker = join(dir, build.id)
  if (decide(build, existsSync(marker)) === 'already-sent') {
    summary(`\nBuild ${build.appBuildVersion} (native version \`${short}\`) was already sent to TestFlight.`)
    return
  }
  const notes = existsSync('docs/whats-new.md') ? readFileSync('docs/whats-new.md', 'utf8') : ''
  // Marked sent even when the submission fails: the failure fails this job once, and the next
  // merge doesn't retry a build that may already be on TestFlight (Dec 8 2026: build 13 was sent
  // by hand, and every merge then failed trying to send it again).
  writeFileSync(marker, new Date().toISOString())
  summary(notesSummary(notes))
  execFileSync('eas', submitArgs(build.id), { stdio: 'inherit' })
  console.log(`::notice::Sent iPhone build ${build.appBuildVersion} to TestFlight: it runs this update.`)
  summary(`\nSent build ${build.appBuildVersion} (native version \`${short}\`) to TestFlight with its notes. Apple takes 10-20 minutes to process it.`)
}

if (import.meta.url === `file://${process.argv[1]}`) main()
