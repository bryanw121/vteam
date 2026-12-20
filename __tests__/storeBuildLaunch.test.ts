import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * Dec 19 2026: App Review rejected build 23 for crashing on launch. The crash had been fixed for
 * phones only by an over-the-air update (#720), but a fresh install opens the code bundled in the
 * app first. A store build must therefore prove its own bundled code opens before it is signed:
 * the store build workflow opens this commit's Release build on a fresh simulator first.
 */
const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

describe('store builds open on a fresh install before they are made', () => {
  const wf = read('.github/workflows/ios-store-build.yml')

  it('runs the launch check before the store build and the TestFlight upload', () => {
    const check = wf.indexOf('run: bash scripts/ci/ios-launch-check.sh')
    const build = wf.indexOf('eas build --platform ios')
    const submit = wf.indexOf('run: eas submit')
    expect(check).toBeGreaterThan(-1)
    expect(build).toBeGreaterThan(check)
    expect(submit).toBeGreaterThan(build)
  })

  it('never sends a build to App Review, only to the internal TestFlight group', () => {
    expect(wf).toMatch(/eas submit[^\n]*-g "Team \(Expo\)"/)
    expect(wf).not.toMatch(/--auto-submit|submitForReview|submit-for-review/)
  })

  it('uses no Expo cloud build (local build on GitHub)', () => {
    expect(wf).toMatch(/eas build[^\n]*--local/)
  })

  it('fails when the app is not still running after the wait', () => {
    const sh = read('scripts/ci/ios-launch-check.sh')
    expect(sh).toMatch(/simctl (create|clone)/)
    expect(sh).toMatch(/simctl erase/)
    expect(sh).toMatch(/kill -0 "\$PID"/)
    expect(sh).toMatch(/exit 1/)
  })
})
