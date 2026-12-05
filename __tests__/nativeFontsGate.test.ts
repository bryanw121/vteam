/**
 * Dec 5 2026: on iPhone the Events title and the loading screen's "vteam" were drawn in the
 * system font. Both rendered before Outfit finished registering, and iOS keeps text that was
 * drawn earlier in the fallback font. The root layout now mounts nothing with text until the
 * fonts are loaded: the app tree waits for `fontsLoaded`, and so does the splash's wordmark.
 */
import fs from 'fs'
import path from 'path'

const layout = fs.readFileSync(path.join(__dirname, '..', 'app', '_layout.tsx'), 'utf8')

describe('native fonts load before any text mounts', () => {
  it('the app tree (every screen) waits for fontsLoaded', () => {
    const stack = layout.indexOf('<Stack')
    expect(stack).toBeGreaterThan(-1)
    // The JSX condition right before the Stack must include fontsLoaded.
    const guard = layout.slice(layout.lastIndexOf('{', stack), stack)
    expect(guard).toMatch(/fontsLoaded/)
  })

  it('the splash only draws its text once fonts are loaded', () => {
    expect(layout).toMatch(/fontsLoaded\s*&&\s*<AppSplashContent\s*\/>/)
    expect(layout).toMatch(/<AppSplash\b[^>]*fontsLoaded=\{fontsLoaded\}/)
  })

  it('no other component in the root layout renders AppSplashContent unguarded', () => {
    const uses = layout.match(/<AppSplashContent\b/g) ?? []
    expect(uses).toHaveLength(1)
  })
})
