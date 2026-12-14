import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'

// Phones get every merge (#503): over-the-air updates after CI passes, and store builds that work.
// Dec 4 2026: the EAS store profiles had no Supabase URL or key, so a store build could not have
// reached the database; nothing checked it until a phone would have shown it.
const ROOT = join(__dirname, '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const eas = JSON.parse(read('eas.json'))
const live = JSON.parse(read('constants/betaSite.json')).liveSupabaseRef as string

/** Optional settings: the app runs without them (a missing one only turns a feature off). */
const OPTIONAL = new Set([
  'EXPO_PUBLIC_BUILD_SHA', // web deploy-skew check
  'EXPO_PUBLIC_SITE_STAGE', // the beta site badge
  'EXPO_PUBLIC_TEXASAO_SCORES_URL', // a test override for one live-scores sheet
  'EXPO_PUBLIC_VAPID_PUBLIC_KEY', // web push only
  'EXPO_PUBLIC_X', // not a setting (a comment's example)
])

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === 'node_modules' ? [] : sources(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

// Dec 14 2026: phones had no Sentry key, so an iPhone crash on start left no stack trace anywhere.
// The DSN is required now, like the Supabase settings.
it('every store build profile has every setting the app needs, pointing at live', () => {
  const needed = new Set<string>()
  for (const dir of ['app', 'components', 'constants', 'contexts', 'hooks', 'lib', 'utils']) {
    for (const f of sources(join(ROOT, dir))) {
      for (const m of readFileSync(f, 'utf8').matchAll(/process\.env\.(EXPO_PUBLIC_[A-Z0-9_]+)/g)) needed.add(m[1])
    }
  }
  for (const profile of ['preview', 'production']) {
    const env = eas.build[profile].env as Record<string, string>
    const missing = [...needed].filter(k => !OPTIONAL.has(k) && !env[k])
    expect({ profile, missing }).toEqual({ profile, missing: [] })
    expect(env.EXPO_PUBLIC_SUPABASE_URL).toBe(`https://${live}.supabase.co`)
    expect(JSON.parse(Buffer.from(env.EXPO_PUBLIC_SUPABASE_ANON_KEY.split('.')[1], 'base64').toString())).toMatchObject({ ref: live, role: 'anon' })
  }
})

it('publishes to phones only after CI passed on that commit, and never native code to old builds', () => {
  const wf = read('.github/workflows/phone-update.yml')
  expect(wf).toMatch(/workflows: \[CI\]/)
  expect(wf).toMatch(/workflow_run\.conclusion == 'success'/)
  expect(wf).toMatch(/ref: \$\{\{ github\.event\.workflow_run\.head_sha/)
  expect(wf).toMatch(/eas update --channel production/)
  expect(JSON.parse(read('app.json')).expo.runtimeVersion).toEqual({ policy: 'fingerprint' })
  expect(read('.github/workflows/ci.yml')).toMatch(/^name: CI$/m)
})

it('the app is linked to its Expo project, and app.json lists nothing twice', () => {
  // eas init writes the resolved config back into app.json, plugin output included (#509 doubled
  // the blocked permissions and copied in the calendar plugin's own ones).
  const expo = JSON.parse(readFileSync(join(__dirname, '..', 'app.json'), 'utf8')).expo
  const projectId = expo.extra?.eas?.projectId
  expect(projectId).toMatch(/^[0-9a-f-]{36}$/)
  expect(expo.updates?.url).toBe(`https://u.expo.dev/${projectId}`)
  expect(expo.android.permissions).toBeUndefined()
  const lists: unknown[][] = []
  const walk = (v: unknown) => {
    if (Array.isArray(v)) { lists.push(v); v.forEach(walk) }
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(expo)
  for (const list of lists) {
    const plain = list.filter((x) => typeof x === 'string')
    expect(plain).toEqual([...new Set(plain)])
  }
})

it('the phone update job runs on a Node that eas-cli and Metro accept', () => {
  // eas-cli 28 and Metro 0.87 need Node 22+; the first run on Node 20 failed installing eas-cli.
  const yml = readFileSync(join(__dirname, '..', '.github', 'workflows', 'phone-update.yml'), 'utf8')
  const versions = [...yml.matchAll(/node-version:\s*'?(\d+)/g)].map((m) => Number(m[1]))
  expect(versions.length).toBeGreaterThan(0)
  for (const v of versions) expect(v).toBeGreaterThanOrEqual(22)
})

it('the Simulator build is the store app on the Simulator, and never takes a build number', () => {
  // `simulator-live` (.eas/workflows/simulator.yml) installs on a Mac's iPhone Simulator to check
  // screens on several iPhones. It must be the store app (same settings, same update channel, so
  // over-the-air updates reach it) and must not bump the store's build number.
  // Settings are written out, not inherited (storeReadiness.test.ts reads each profile's own env).
  const sim = eas.build['simulator-live']
  expect(sim).toMatchObject({ channel: 'production', ios: { simulator: true } })
  expect(sim.env).toEqual(eas.build.production.env)
  expect(sim.autoIncrement).toBeUndefined()
  expect(read('.eas/workflows/simulator.yml')).toMatch(/profile: simulator-live/)
  expect(read('.eas/workflows/simulator.yml')).toMatch(/branches: \['simulator-build'\]/)
})
