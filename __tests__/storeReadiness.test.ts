import { existsSync, readFileSync } from 'fs'
import { join } from 'path'

// The App Store and Google Play launch (#491, Dec 4 2026). Each rule here is one a reviewer
// rejects for, or one that breaks the store build, found in the Dec 4 audit.
const ROOT = join(__dirname, '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const expo = JSON.parse(read('app.json')).expo
const eas = JSON.parse(read('eas.json'))
const plugin = (name: string) => {
  const p = expo.plugins.find((x: unknown) => (Array.isArray(x) ? x[0] : x) === name)
  return Array.isArray(p) ? p[1] : p ? {} : undefined
}

describe('sign-in (guideline 4.8)', () => {
  it('every screen that offers Google sign-in offers Sign in with Apple too', () => {
    for (const screen of ['app/(auth)/login.tsx', 'app/(auth)/register.tsx']) {
      const src = read(screen)
      if (src.includes('<GoogleButton')) expect(src).toMatch(/<AppleButton[\s\S]*signInWithApple/)
    }
  })
  it('the iPhone build can use Sign in with Apple', () => {
    expect(expo.ios.usesAppleSignIn).toBe(true)
    expect(plugin('expo-apple-authentication')).toBeDefined()
    expect(existsSync(join(ROOT, 'components/auth/AppleButton.ios.tsx'))).toBe(true)
  })
})

describe('permissions (guideline 5.1.1, Play permissions policy)', () => {
  it('asks for no microphone, camera or reminders: the app uses none of them', () => {
    expect(plugin('expo-image-picker')).toMatchObject({ microphonePermission: false, cameraPermission: false })
    expect(plugin('expo-calendar')).toMatchObject({ remindersPermission: false })
    for (const p of ['RECORD_AUDIO', 'CAMERA']) expect(expo.android.blockedPermissions).toContain(`android.permission.${p}`)
  })
  it('every permission prompt says what VTeam uses it for', () => {
    expect(plugin('expo-image-picker').photosPermission).toMatch(/^Allow VTeam to use your photos for /)
    expect(plugin('expo-calendar').calendarPermission).toMatch(/^Allow VTeam to add games to your calendar/)
    expect(JSON.stringify(expo)).not.toMatch(/\$\(PRODUCT_NAME\)/)
  })
})

describe('build and updates', () => {
  it('iPhone only for now (no iPad review or screenshots)', () => {
    expect(expo.ios.supportsTablet).toBe(false)
  })
  it('ships with over-the-air updates tied to the native code, on a channel per build', () => {
    expect(JSON.parse(read('package.json')).dependencies['expo-updates']).toBeDefined()
    // fingerprint, not appVersion: a native change merged without a version bump gets a new runtime
    // version, so its update reaches no installed build that lacks the native code (#503).
    expect(expo.runtimeVersion).toEqual({ policy: 'fingerprint' })
    for (const profile of ['preview', 'production']) expect(eas.build[profile].channel).toBe(profile)
  })
  it('names no SDK version in app.json (the installed expo package decides)', () => {
    expect(expo.sdkVersion).toBeUndefined()
  })
  it('asks for a push token with the EAS project id', () => {
    expect(read('utils/pushNotifications.ts')).toMatch(/getExpoPushTokenAsync\(\{ projectId \}\)/)
  })
})

describe('App Store Connect (Dec 4 2026: app record 6843141800, team 82WZPXAN6U)', () => {
  it('eas submit knows which app and team to upload to (a blank id stops the upload)', () => {
    const ios = eas.submit.production.ios
    expect(ios.ascAppId).toMatch(/^\d{9,}$/)
    expect(ios.appleTeamId).toMatch(/^[A-Z0-9]{10}$/)
  })
  it('the bundle id matches the App ID registered with Apple', () => {
    expect(expo.ios.bundleIdentifier).toBe('com.vteamvolleyball.app')
  })
})

// Dec 4 2026: label builds weren't uploaded anywhere, so each TestFlight build needed
// Bryan at a terminal. The TestFlight workflow builds and uploads on its own.
describe('TestFlight workflow', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const yaml = require('js-yaml') as { load: (s: string) => any }
  const wf = yaml.load(read('.eas/workflows/testflight.yml'))
  const jobs = Object.values(wf.jobs) as any[]

  it('runs on merges to main', () => {
    expect(wf.on.push.branches).toEqual(['main'])
  })
  it('builds iOS production only when the native code has no build yet', () => {
    const build = jobs.find(j => j.type === 'build')
    expect(build.params).toEqual({ platform: 'ios', profile: 'production' })
    expect(build.if).toMatch(/!needs\.\w+\.outputs\.build_id/)
  })
  it('uploads that build with the production submit profile, and never to App Review', () => {
    const submit = jobs.find(j => j.type === 'submit')
    expect(submit.params.build_id).toMatch(/outputs\.build_id/)
    expect(JSON.stringify(wf)).not.toMatch(/submit_for_review|submitForReview|release/i)
    expect(eas.submit.production.ios.ascAppId).toMatch(/^\d+$/)
  })
})
