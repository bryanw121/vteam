import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isBetaBuild, stageEnv, stageProblem } from './vercel-stage.mjs'

const BETA = JSON.parse(readFileSync(new URL('../constants/betaSite.json', import.meta.url), 'utf8'))
const LIVE_URL = `https://${BETA.liveSupabaseRef}.supabase.co`
const live = { VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main', EXPO_PUBLIC_SUPABASE_URL: LIVE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'live-anon', EXPO_PUBLIC_VAPID_PUBLIC_KEY: 'vapid' }
const betaBranch = { ...live, VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: BETA.branch }

test('production keeps its own settings and passes against live', () => {
  const env = stageEnv(live)
  assert.equal(env.EXPO_PUBLIC_SUPABASE_URL, LIVE_URL)
  assert.equal(env.EXPO_PUBLIC_SITE_STAGE, undefined)
  assert.equal(stageProblem(env), null)
})

test('the beta branch builds against beta whatever the dashboard says', () => {
  assert.equal(isBetaBuild(betaBranch), true)
  const env = stageEnv(betaBranch)
  assert.equal(env.EXPO_PUBLIC_SUPABASE_URL, BETA.supabaseUrl)
  assert.equal(env.SUPABASE_URL, BETA.supabaseUrl)
  assert.equal(env.EXPO_PUBLIC_SUPABASE_ANON_KEY, BETA.supabaseAnonKey)
  assert.equal(env.EXPO_PUBLIC_WEB_ORIGIN, BETA.origin)
  assert.equal(env.EXPO_PUBLIC_SITE_STAGE, 'beta')
  assert.equal(env.EXPO_PUBLIC_VAPID_PUBLIC_KEY, undefined)
  assert.equal(stageProblem(env), null)
})

test('production pointed at beta, or labelled beta, refuses to build', () => {
  assert.match(stageProblem({ ...live, EXPO_PUBLIC_SUPABASE_URL: BETA.supabaseUrl }), /live database/)
  assert.match(stageProblem({ ...live, SUPABASE_URL: BETA.supabaseUrl }), /live database/)
  assert.match(stageProblem({ ...live, EXPO_PUBLIC_SUPABASE_URL: '' }), /live database/)
  assert.match(stageProblem({ ...live, EXPO_PUBLIC_SITE_STAGE: 'beta' }), /labelled/)
})

test('a beta build that kept live settings refuses to build', () => {
  assert.match(stageProblem(betaBranch), /beta database/)
  assert.match(stageProblem({ ...stageEnv(betaBranch), SUPABASE_URL: LIVE_URL }), /beta database/)
  assert.match(stageProblem({ ...stageEnv(betaBranch), EXPO_PUBLIC_SITE_STAGE: undefined }), /BETA label/)
})

test('other preview branches are not the beta site', () => {
  const pr = { ...live, VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'some-pr' }
  assert.equal(isBetaBuild(pr), false)
  assert.equal(stageEnv(pr).EXPO_PUBLIC_SUPABASE_URL, LIVE_URL)
  assert.match(stageProblem(pr), /not built/)
})

test('a local build (no Vercel) is left alone', () => {
  assert.equal(stageProblem({ EXPO_PUBLIC_SUPABASE_URL: 'https://shotsmock.supabase.co' }), null)
})

test('vercel.json builds production and the beta branch only, through the stage script', () => {
  const cfg = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
  assert.match(cfg.buildCommand, /node scripts\/vercel-stage\.mjs npm run build:web/)
  const skips = (env) => {
    // ignoreCommand: exit 0 means skip. Evaluate its two tests the way sh would.
    const m = /\[ "\$VERCEL_ENV" = "preview" \] && \[ "\$VERCEL_GIT_COMMIT_REF" != "(\w+)" \]/.exec(cfg.ignoreCommand)
    assert.ok(m, `unexpected ignoreCommand: ${cfg.ignoreCommand}`)
    return env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF !== m[1]
  }
  assert.equal(skips({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main' }), false)
  assert.equal(skips({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: BETA.branch }), false)
  assert.equal(skips({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feature' }), true)
  // a missing VERCEL_ENV builds rather than silently skipping production (#315)
  assert.equal(skips({}), false)
})

test('the beta site has the same Supabase project ci.yml uses', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
  assert.ok(ci.includes(`EXPO_PUBLIC_SUPABASE_URL: ${BETA.supabaseUrl}`))
  assert.ok(ci.includes(`EXPO_PUBLIC_SUPABASE_ANON_KEY: ${BETA.supabaseAnonKey}`))
})
