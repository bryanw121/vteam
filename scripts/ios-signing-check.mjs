#!/usr/bin/env node
/**
 * Before an iPhone build is spent: does every target, capability and App Group the app now asks for
 * have its Apple setup and Expo profile (config/ios-signing.json)? Dec 13 2026: the widget added an
 * extension target and an App Group nobody set up, and the build failed at signing.
 *
 *   node scripts/ios-signing-check.mjs            reads `npx expo config --type introspect --json`
 *   node scripts/ios-signing-check.mjs <file>     reads a saved introspect JSON
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

/** Targets the app asks Apple to sign: bundle id → entitlements. */
export function requiredTargets(config) {
  const out = {}
  const ios = config?.ios ?? {}
  if (ios.bundleIdentifier) out[ios.bundleIdentifier] = ios.entitlements ?? {}
  for (const ext of config?.extra?.eas?.build?.experimental?.ios?.appExtensions ?? []) {
    if (ext?.bundleIdentifier) out[ext.bundleIdentifier] = ext.entitlements ?? {}
  }
  return out
}

/** Problems: anything required that config/ios-signing.json doesn't list as set up. */
export function signingProblems(config, setUp) {
  const problems = []
  for (const [bundleId, entitlements] of Object.entries(requiredTargets(config))) {
    const known = setUp.targets?.[bundleId]
    if (!known) {
      problems.push(`${bundleId}: new iPhone target with no Apple App ID / Expo profile set up`)
      continue
    }
    for (const key of Object.keys(entitlements)) {
      if (!known.capabilities?.includes(key)) problems.push(`${bundleId}: capability ${key} isn't set up on Apple / in its profile`)
    }
    for (const group of entitlements['com.apple.security.application-groups'] ?? []) {
      if (!known.appGroups?.includes(group)) problems.push(`${bundleId}: App Group ${group} isn't registered or assigned`)
    }
  }
  return problems
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const config = process.argv[2]
    ? JSON.parse(readFileSync(process.argv[2], 'utf8'))
    : JSON.parse(execFileSync('npx', ['expo', 'config', '--type', 'introspect', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
  const setUp = JSON.parse(readFileSync(new URL('../config/ios-signing.json', import.meta.url), 'utf8'))
  const problems = signingProblems(config, setUp)
  if (problems.length) {
    console.error('iPhone signing isn\'t set up for:\n' + problems.map(p => `- ${p}`).join('\n') + '\nSee the note in config/ios-signing.json.')
    process.exit(1)
  }
  console.log(`iPhone signing: ${Object.keys(requiredTargets(config)).length} target(s), all set up.`)
}
