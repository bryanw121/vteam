#!/usr/bin/env node
/**
 * The Android side of testflight-reach.mjs: after a phone update is published, make sure an Android
 * build that can run it is on Google Play's closed test, building one only when none exists for its
 * native code.
 *
 * Dec 12 2026: only iPhones got new builds on merge. Android's only Play build was from Dec 8, and
 * the native code changed after it, so every over-the-air update since went to a runtime version no
 * Android phone had: a tester installed the Dec 8 build from Play and it didn't load the app.
 *
 * Uploads with the Google service account key stored on Expo, to the track in eas.json
 * (submit.production.android: "alpha", the closed test). Never production. Each build is sent once
 * (a marker file the workflow keeps in the Actions cache).
 *
 *   node scripts/play-reach.mjs <updates.json> [--submitted-dir DIR]
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { decide, newestBuild } from './testflight-reach.mjs'

/** The Android runtime version from `eas update --json` output (one update per platform). */
export function androidRuntime(updates) {
  const list = Array.isArray(updates) ? updates : []
  return list.find(u => u?.platform === 'android')?.runtimeVersion ?? null
}

/** The `eas build` arguments for a missing build: Android production (.aab), waited for. */
export const BUILD_ARGS = ['build', '-p', 'android', '--profile', 'production', '--non-interactive', '--wait', '--json']

/** The `eas submit` arguments: the closed test track from eas.json, never production. */
export function submitArgs(buildId) {
  return ['submit', '-p', 'android', '--id', buildId, '--profile', 'production', '--non-interactive', '--no-wait']
}

const eas = args => JSON.parse(execFileSync('eas', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 32 << 20 }))
const summary = line => process.env.GITHUB_STEP_SUMMARY && appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n')
const findBuild = runtime => newestBuild(eas(['build:list', '-p', 'android', '-e', 'production', '--status', 'finished',
  '--runtime-version', runtime, '--limit', '5', '--json', '--non-interactive']))

function main() {
  const [file, flag, dirArg] = process.argv.slice(2)
  const dir = flag === '--submitted-dir' ? dirArg : '.play-submitted'
  mkdirSync(dir, { recursive: true })
  const runtime = androidRuntime(JSON.parse(readFileSync(file, 'utf8')))
  if (!runtime) { console.log('::warning::No Android update in the publish output.'); return }
  const short = runtime.slice(0, 10)

  let build = findBuild(runtime)
  if (decide(build, false) === 'build') {
    console.log(`::notice::The native code changed (version ${short}) and has no Android build yet: building one.`)
    summary(`\nNative version \`${short}\` had no Android build: started one (uses one of the plan's monthly builds).`)
    const out = eas(BUILD_ARGS)
    build = newestBuild(Array.isArray(out) ? out : [out]) ?? findBuild(runtime)
    if (!build) throw new Error(`The Android build for ${short} finished but can't be found.`)
  }
  const marker = join(dir, build.id)
  if (decide(build, existsSync(marker)) === 'already-sent') {
    summary(`\nAndroid build ${build.appBuildVersion} (native version \`${short}\`) was already sent to Google Play.`)
    return
  }
  // Marked sent only once the upload worked (Dec 12 2026: the first upload failed because the Google
  // key wasn't on Expo yet, but the marker was already written, so no later merge would retry it).
  try {
    execFileSync('eas', submitArgs(build.id), { stdio: 'inherit' })
  } catch (err) {
    console.log(`::error::Android build ${build.appBuildVersion} didn't reach Google Play. Check the Google service account key on expo.dev (Credentials > Android). The next merge tries again.`)
    throw err
  }
  writeFileSync(marker, new Date().toISOString())
  console.log(`::notice::Sent Android build ${build.appBuildVersion} to Google Play's closed test: it runs this update.`)
  summary(`\nSent Android build ${build.appBuildVersion} (native version \`${short}\`) to Google Play's closed test.`)
}

if (import.meta.url === `file://${process.argv[1]}`) main()
