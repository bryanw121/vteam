import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { __resetHereForTests, hereLocation, rememberHere, subscribeHere } from '../lib/hereLocation'

/**
 * Where the device is (#709) stays on the device, coarse, and out of every request. The Privacy
 * Policy says the device's location is never saved or sent: these hold that true as code changes.
 */
const ROOT = resolve(__dirname, '..')
function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === 'node_modules' ? [] : files(p)
    return /\.tsx?$/.test(name) ? [relative(ROOT, p).split('\\').join('/')] : []
  })
}
const all = ['app', 'components', 'hooks', 'lib', 'utils', 'contexts', 'api'].flatMap(d => files(join(ROOT, d)))
/** Files whose imports resolve to `mod` (a repo path without extension). */
const importers = (mod: string) => all.filter(f => {
  const specs = [...readFileSync(join(ROOT, f), 'utf8').matchAll(/from\s+'(\.[^']+)'/g)].map(m => m[1])
  return specs.some(s => relative(ROOT, resolve(ROOT, f, '..', s)).split('\\').join('/') === mod)
})

describe('the device location (#709)', () => {
  beforeEach(() => __resetHereForTests())

  it('is rounded to about 1 km before anything keeps it', () => {
    rememberHere(30.267153, -97.743061)
    expect(hereLocation()).toEqual({ latitude: 30.27, longitude: -97.74 })
  })

  it('tells listeners only when the rounded place changes, and ignores nonsense', () => {
    const seen = jest.fn()
    const off = subscribeHere(seen)
    rememberHere(30.2671, -97.7431)
    rememberHere(30.2689, -97.7412)
    expect(seen).toHaveBeenCalledTimes(1)
    rememberHere(Number.NaN, 1)
    expect(hereLocation()).toEqual({ latitude: 30.27, longitude: -97.74 })
    off()
  })

  it('is never written to storage', () => {
    const src = readFileSync(join(ROOT, 'lib/hereLocation.ts'), 'utf8')
    expect(src).not.toMatch(/AsyncStorage|localStorage|sessionStorage|SecureStore|indexedDB/)
  })

  it('is set only by the location reader, and read only through useHereLocation', () => {
    expect(importers('lib/hereLocation').sort()).toEqual(['hooks/useHereLocation.ts', 'lib/deviceLocation.ts', 'lib/deviceLocation.web.ts'])
  })

  it('is read only by screens and components, never by a hook, fetcher or api module that could send it', () => {
    const readers = importers('hooks/useHereLocation')
    expect(readers.length).toBeGreaterThan(0)
    for (const f of readers) expect(f).toMatch(/^(app|components)\//)
  })
})
