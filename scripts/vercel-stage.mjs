#!/usr/bin/env node
// The beta site (beta.vteamvolleyball.com): the `beta` branch, which a workflow keeps equal to
// `main`, built by Vercel as a preview with the vteam beta database. Its settings come from
// `constants/betaSite.json` (public values: the beta URL and anon key are in ci.yml too), never
// from Vercel's dashboard, so no one can point it at live by setting a variable.
//
// `node scripts/vercel-stage.mjs <command…>` runs the build command with the stage's settings,
// and refuses to build (exit 1) when a build would talk to the wrong database: production must
// use live, the beta branch must use beta.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const BETA = JSON.parse(readFileSync(new URL('../constants/betaSite.json', import.meta.url), 'utf8'))

const refOf = url => /^https?:\/\/([^./:]+)\./.exec(url ?? '')?.[1] ?? ''

/** Whether this Vercel build is the beta site's. */
export function isBetaBuild(env, beta = BETA) {
  return env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === beta.branch
}

/** The environment the build runs with: the beta site's settings on its branch, else unchanged. */
export function stageEnv(env, beta = BETA) {
  if (!isBetaBuild(env, beta)) return { ...env }
  const next = {
    ...env,
    EXPO_PUBLIC_SUPABASE_URL: beta.supabaseUrl,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: beta.supabaseAnonKey,
    SUPABASE_URL: beta.supabaseUrl,
    SUPABASE_ANON_KEY: beta.supabaseAnonKey,
    EXPO_PUBLIC_WEB_ORIGIN: beta.origin,
    EXPO_PUBLIC_SITE_STAGE: 'beta',
  }
  // Live's web push key would subscribe beta browsers to live's sender; beta sends no pushes.
  delete next.EXPO_PUBLIC_VAPID_PUBLIC_KEY
  return next
}

/** Why this build must not run, or null. Called with the environment the build will get. */
export function stageProblem(env, beta = BETA) {
  const ref = refOf(env.EXPO_PUBLIC_SUPABASE_URL)
  const serverRef = refOf(env.SUPABASE_URL || env.EXPO_PUBLIC_SUPABASE_URL)
  if (env.VERCEL_ENV === 'production') {
    if (ref !== beta.liveSupabaseRef || serverRef !== beta.liveSupabaseRef) return `production must use the live database (${beta.liveSupabaseRef}); this build has ${ref || 'none'} / ${serverRef || 'none'}`
    if (env.EXPO_PUBLIC_SITE_STAGE === 'beta') return 'production is labelled as the beta site (EXPO_PUBLIC_SITE_STAGE=beta)'
    return null
  }
  if (isBetaBuild(env, beta)) {
    if (ref !== beta.betaSupabaseRef || serverRef !== beta.betaSupabaseRef) return `the beta site must use the beta database (${beta.betaSupabaseRef}); this build has ${ref || 'none'} / ${serverRef || 'none'}`
    if (env.EXPO_PUBLIC_SITE_STAGE !== 'beta') return 'the beta site is missing its BETA label (EXPO_PUBLIC_SITE_STAGE)'
    return null
  }
  if (env.VERCEL_ENV === 'preview') return `previews other than the ${beta.branch} branch are not built (vercel.json ignoreCommand); this one is ${env.VERCEL_GIT_COMMIT_REF || 'unknown'}`
  return null
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const command = process.argv.slice(2).join(' ')
  if (!command) { console.error('usage: node scripts/vercel-stage.mjs <build command>'); process.exit(2) }
  const env = stageEnv(process.env)
  const problem = stageProblem(env)
  if (problem) { console.error(`vercel-stage: refusing to build: ${problem}`); process.exit(1) }
  if (isBetaBuild(process.env)) console.log(`vercel-stage: building the beta site (${BETA.origin}) against the beta database`)
  const r = spawnSync(command, { stdio: 'inherit', shell: true, env })
  process.exit(r.status ?? 1)
}
