#!/usr/bin/env node
/**
 * After a phone update is published: make sure an iPhone build that can run it is on TestFlight.
 *
 * Dec 5 2026: the update for the current native code was published, but the iPhone build for that
 * native code had never been uploaded, so the TestFlight build installed (Build 5, made before #507
 * changed native settings) never got it. The TestFlight workflow (.eas/workflows/testflight.yml)
 * skips building when a build for the fingerprint exists, without asking whether it was uploaded.
 *
 * This finds the newest finished iOS `production` build for the update's runtime version and, unless
 * this repository already sent it (a marker file the workflow keeps in the Actions cache), submits
 * it to TestFlight. It lists the recent iPhone builds in the job summary either way.
 *
 *   node scripts/testflight-reach.mjs <updates.json> [--submitted-dir DIR]
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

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

/** What to do for the update's runtime: submit a build, nothing (already sent), or warn (no build). */
export function decide(build, alreadySent) {
  if (!build) return 'no-build'
  return alreadySent ? 'already-sent' : 'submit'
}

const eas = args => JSON.parse(execFileSync('eas', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }))
const summary = line => process.env.GITHUB_STEP_SUMMARY && appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n')

function main() {
  const [file, flag, dirArg] = process.argv.slice(2)
  const dir = flag === '--submitted-dir' ? dirArg : '.testflight-submitted'
  mkdirSync(dir, { recursive: true }) // the cache save step needs the folder even when nothing was sent
  const runtime = iosRuntime(JSON.parse(readFileSync(file, 'utf8')))
  if (!runtime) { console.log('::warning::No iOS update in the publish output.'); return }

  const recent = eas(['build:list', '-p', 'ios', '-e', 'production', '--limit', '8', '--json', '--non-interactive'])
  summary('\n#### iPhone builds (production)\n\n| Build | Made | Native version | This update |\n| --- | --- | --- | --- |')
  for (const b of recent) {
    summary(`| ${b.appBuildVersion ?? '?'} | ${String(b.createdAt).slice(0, 16)} | ${String(b.runtimeVersion).slice(0, 10)} | ${b.runtimeVersion === runtime ? 'can run it' : 'can\'t'} |`)
  }

  const build = newestBuild(eas(['build:list', '-p', 'ios', '-e', 'production', '--status', 'finished',
    '--runtime-version', runtime, '--limit', '5', '--json', '--non-interactive']))
  const marker = build ? join(dir, build.id) : ''
  const action = decide(build, !!marker && existsSync(marker))
  if (action === 'no-build') {
    console.log(`::warning::No iPhone build can run this update (native version ${runtime.slice(0, 10)}). The TestFlight workflow on Expo builds one when native code changes; until it is on TestFlight, iPhones keep the last update their build can run.`)
    summary(`\nNo iPhone build for native version \`${runtime.slice(0, 10)}\` yet.`)
    return
  }
  if (action === 'already-sent') {
    summary(`\nBuild ${build.appBuildVersion} (native version \`${runtime.slice(0, 10)}\`) was already sent to TestFlight.`)
    return
  }
  execFileSync('eas', ['submit', '-p', 'ios', '--id', build.id, '--profile', 'production', '--non-interactive', '--no-wait'], { stdio: 'inherit' })
  writeFileSync(marker, new Date().toISOString())
  console.log(`::notice::Sent iPhone build ${build.appBuildVersion} to TestFlight: it runs this update.`)
  summary(`\nSent build ${build.appBuildVersion} (native version \`${runtime.slice(0, 10)}\`) to TestFlight. Apple takes 10-20 minutes to process it.`)
}

if (import.meta.url === `file://${process.argv[1]}`) main()
