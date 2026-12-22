// Packages only a tap needs stay out of the web's first-load scripts (Dec 9 2026: the budget in
// scripts/shots/first-visit-budget.json had no room left, and the photo picker and the phone OAuth
// helpers were in it only because two lazy screens shared them, which puts them in __common).
// Load them with import() where they're used; a type-only import is fine.
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

const ON_TAP_ONLY = ['expo-image-picker', 'expo-auth-session', 'expo-web-browser']
const ROOTS = ['app', 'components', 'hooks', 'lib', 'contexts', 'utils']
// Native-only files never reach the web bundle.
const NATIVE_ONLY = /\.(ios|android|native)\.tsx?$/
// Web has its own file next to these, so the shared one is native-only in practice.
const HAS_WEB_TWIN = (file: string) => {
  const web = file.replace(/\.(tsx?)$/, '.web.$1')
  try { return statSync(web).isFile() } catch { return false }
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx?$/.test(name) ? [p] : []
  })
}

test('photo picker and phone sign-in helpers are imported only on demand', () => {
  const offenders: string[] = []
  for (const file of ROOTS.flatMap(files)) {
    if (NATIVE_ONLY.test(file) || HAS_WEB_TWIN(file)) continue
    const src = readFileSync(file, 'utf8')
    for (const pkg of ON_TAP_ONLY) {
      const staticImport = new RegExp(`^import (?!type )[^\\n]*from '${pkg}'`, 'm')
      if (staticImport.test(src) || src.includes(`require('${pkg}')`)) offenders.push(`${file}: ${pkg}`)
    }
  }
  expect(offenders).toEqual([])
})

// 47 KB every web visit downloaded and never used (Dec 21 2026): `react-native-url-polyfill/auto`
// does nothing in a browser, but importing it still brings its whole URL parser.
test('the URL polyfill is imported only where the web has its own file', () => {
  const offenders = ROOTS.flatMap(files).filter(file => !NATIVE_ONLY.test(file) && !HAS_WEB_TWIN(file)
    && /(import|require\()\s*['"]react-native-url-polyfill|from ['"]react-native-url-polyfill/.test(readFileSync(file, 'utf8')))
  expect(offenders).toEqual([])
})
