import { existsSync, readdirSync, readFileSync } from 'fs'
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
    for (const p of ['RECORD_AUDIO', 'CAMERA', 'WRITE_EXTERNAL_STORAGE']) expect(expo.android.blockedPermissions).toContain(`android.permission.${p}`)
  })
  it('Android: a permission nobody reviewed fails the build (Play rejects photo/media, background location, SMS)', () => {
    const { execFileSync } = require('node:child_process')
    const { mkdtempSync, writeFileSync } = require('node:fs')
    const { tmpdir } = require('node:os')
    const script = join(ROOT, 'scripts/android-permissions.mjs')
    const src = readFileSync(script, 'utf8')
    for (const p of ['READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'ACCESS_BACKGROUND_LOCATION', 'READ_SMS', 'WRITE_EXTERNAL_STORAGE']) {
      expect(src).not.toContain(`'android.permission.${p}'`)
    }
    const dir = mkdtempSync(join(tmpdir(), 'perm-'))
    const run = (xml: string) => {
      writeFileSync(join(dir, 'm.xml'), xml)
      try { execFileSync('node', [script, join(dir, 'm.xml')], { stdio: 'pipe' }); return 'ok' } catch { return 'fail' }
    }
    const ok = '<uses-permission android:name="android.permission.INTERNET"/><uses-permission android:name="android.permission.CAMERA" tools:node="remove"/>'
    expect(run(ok)).toBe('ok')
    expect(run(ok + '<uses-permission android:name="android.permission.READ_MEDIA_IMAGES"/>')).toBe('fail')
  })
  it('asks for location only while the app is open, and only roughly (the nearest city)', () => {
    expect(plugin('expo-location')).toMatchObject({
      locationAlwaysAndWhenInUsePermission: false, locationAlwaysPermission: false,
      isIosBackgroundLocationEnabled: false, isAndroidBackgroundLocationEnabled: false,
    })
    for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_BACKGROUND_LOCATION']) expect(expo.android.blockedPermissions).toContain(`android.permission.${p}`)
  })
  it('every permission prompt says what VTeam uses it for', () => {
    expect(plugin('expo-image-picker').photosPermission).toMatch(/^Allow VTeam to use your photos for /)
    expect(plugin('expo-calendar').calendarPermission).toMatch(/^Allow VTeam to add games to your calendar/)
    expect(plugin('expo-location').locationWhenInUsePermission).toMatch(/^Allow VTeam to use your location to show games near you/)
    expect(JSON.stringify(expo)).not.toMatch(/\$\(PRODUCT_NAME\)/)
  })
})

describe('build and updates', () => {
  it('declares standard encryption only (HTTPS), so builds skip the export-compliance question', () => {
    expect(expo.ios.config?.usesNonExemptEncryption).toBe(false)
  })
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

  // Dec 7 2026: a fingerprint job on Expo for every merge used up the free plan's 60 CI minutes a
  // month and the workflow then failed for 8 hours. No Expo workflow runs on its own: merges build
  // from GitHub (phone-update.yml), and only when the native code has no iPhone build yet.
  it('no Expo workflow starts on merges, pull requests or a schedule (a branch kept for it is fine)', () => {
    const dir = join(__dirname, '../.eas/workflows')
    for (const f of readdirSync(dir).filter(n => /\.ya?ml$/.test(n))) {
      const on = (yaml.load(readFileSync(join(dir, f), 'utf8')) as any)?.on ?? {}
      const branches: string[] = on.push ? (on.push.branches ?? ['*']) : []
      const onMain = branches.some(b => b === 'main' || b.includes('*'))
      expect({ f, onMain, pr: !!on.pull_request, schedule: !!on.schedule }).toEqual({ f, onMain: false, pr: false, schedule: false })
    }
  })
  it('builds iOS production only when the native code has no build yet', () => {
    const build = jobs.find(j => j.type === 'build')
    expect(build.params).toEqual({ platform: 'ios', profile: 'production' })
    expect(build.if).toMatch(/!needs\.\w+\.outputs\.build_id/)
  })
  it('uploads that build to the internal TestFlight group, and never to App Review', () => {
    const upload = jobs.find(j => j.type === 'testflight')
    expect(upload.params.build_id).toMatch(/outputs\.build_id/)
    expect(upload.params.internal_groups).toEqual(['Team (Expo)'])
    // External groups and submit_beta_review would send it to Beta App Review.
    expect(upload.params.external_groups).toBeUndefined()
    expect(JSON.stringify(wf)).not.toMatch(/submit_for_review|submitForReview|submit_beta_review|release/i)
    expect(eas.submit.production.ios.ascAppId).toMatch(/^\d+$/)
  })
})

describe('EAS cloud builds', () => {
  // Dec 4 2026: the first App Store build failed in its last Xcode step because
  // @sentry/react-native uploads source maps with sentry-cli, and EAS has no Sentry org or
  // auth token. Until one is set up (SENTRY_ORG / SENTRY_PROJECT / SENTRY_AUTH_TOKEN as EAS
  // secrets), every build profile turns the upload off; crash reports still send.
  it('no build profile depends on a Sentry upload it has no credentials for', () => {
    for (const [name, profile] of Object.entries<{ env?: Record<string, string> }>(eas.build)) {
      const env = profile.env ?? {}
      const uploads = env.SENTRY_DISABLE_AUTO_UPLOAD !== 'true'
      if (uploads) expect({ profile: name, org: env.SENTRY_ORG }).toEqual({ profile: name, org: expect.any(String) })
    }
  })
})

describe('EAS project link', () => {
  // Dec 4 2026: a build started from GitHub (expo.dev "Build from GitHub") failed with
  // "EAS project not configured": the project id was only on Bryan's machine, never in app.json.
  // Without it cloud builds can't run, the app asks for no push token, and OTA updates have no URL.
  const PROJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
  it('app.json names the EAS project, its owner and the matching update URL', () => {
    expect(expo.extra?.eas?.projectId).toMatch(PROJECT_ID)
    expect(expo.owner).toBe('bryanw121')
    expect(expo.updates?.url).toBe(`https://u.expo.dev/${expo.extra.eas.projectId}`)
  })
})

describe('EAS builds carry the public Supabase settings', () => {
  // Dec 4 2026: the first TestFlight build crashed on launch. lib/env.ts throws when
  // EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY are missing, and a build started from GitHub has no
  // local .env, so the values were never inlined. They are public (the web app ships them), so
  // every build profile sets them in eas.json: the store profiles (preview, production) on live,
  // as __tests__/phoneUpdates.test.ts requires, the rest on beta.
  const refOf = (url: string) => /^https:\/\/([a-z0-9]+)\.supabase\.co$/.exec(url)?.[1]
  const keyRef = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64').toString()).ref
  const beta = JSON.parse(read('constants/betaSite.json'))
  it.each(Object.keys(eas.build))('%s profile sets a matching Supabase URL and anon key', (name) => {
    const env = eas.build[name].env ?? {}
    const ref = refOf(env.EXPO_PUBLIC_SUPABASE_URL ?? '')
    // A profile on a store channel (production, preview, and simulator-live, which takes the store's
    // updates) runs live's code, so it must point at live; the rest point at beta.
    const live = name === 'production' || name === 'preview' || ['production', 'preview'].includes(eas.build[name].channel)
    expect(ref).toBe(live ? beta.liveSupabaseRef : beta.betaSupabaseRef)
    expect(keyRef(env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? 'x.e30')).toBe(ref)
  })
})
