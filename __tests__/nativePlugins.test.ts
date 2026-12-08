/**
 * A native module whose setup lives in a config plugin must have that plugin in app.json
 * (Dec 7 2026). expo-notifications was used everywhere but its plugin was never listed, so iPhone
 * builds had no `aps-environment` entitlement: no phone could get a push token, and live had none.
 * The module still loads without its plugin, so nothing failed until a push was needed.
 */
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

const ROOT = join(__dirname, '..')
const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')).expo
const plugins: string[] = app.plugins.map((p: unknown) => (Array.isArray(p) ? p[0] : p))

/** Modules that need their config plugin for a store build to work (entitlements, permissions, keys). */
const NEEDS_PLUGIN = [
  'expo-notifications', // aps-environment entitlement, Android notification setup
  'expo-location', // permission strings
  'expo-calendar', // permission strings
  'expo-image-picker', // permission strings
  'expo-apple-authentication', // Sign in with Apple entitlement
  'expo-widgets', // the widget extension, its App Group and bundle id
] as const

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) ? [path] : []
  })
}

const APP_CODE = ['app', 'components', 'hooks', 'lib', 'utils', 'contexts'].flatMap(d => sourceFiles(join(ROOT, d)))
const used = new Set(NEEDS_PLUGIN.filter(mod => APP_CODE.some(f => readFileSync(f, 'utf8').includes(`'${mod}'`))))

it('finds the native modules the app uses', () => {
  expect(used.has('expo-notifications')).toBe(true)
})

it('every native module the app uses has its config plugin in app.json', () => {
  expect([...used].filter(mod => !plugins.includes(mod))).toEqual([])
})
