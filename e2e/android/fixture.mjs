// Creates (or deletes) the one vteam event the Android app flows open, on the beta
// project, as the e2e account. Same naming as the Playwright fixtures
// (`[e2e <tag>] ...`, e2e/env.ts), so e2e/sweep.mjs cleans anything a crashed run leaves.
//
//   node e2e/android/fixture.mjs create   # prints EVENT_ID=<uuid> and EVENT_TITLE=<title>
//   node e2e/android/fixture.mjs delete
//
// With NEW_FLOWS=1 it also makes a game the second test account (e2efriend) hosts, for the flow that
// joins one: JOIN_EVENT_ID=<uuid>.
//
// Env: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, E2E_USERNAME, E2E_PASSWORD,
// E2E_RUN_TAG (CI: r<run id>-<attempt>).
import { createHmac } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { usernameSignIn } from '../usernameSignIn.mjs'

const url = need('EXPO_PUBLIC_SUPABASE_URL')
const anon = need('EXPO_PUBLIC_SUPABASE_ANON_KEY')
const tag = process.env.E2E_RUN_TAG || `local${process.pid}`
const TITLE = `[e2e ${tag}] Android open play`
const JOIN_TITLE = `[e2e ${tag}] Android game to join`
const STALE_HOURS = 3

function need(name) {
  const v = process.env[name]
  if (!v) { console.error(`Missing ${name}`); process.exit(1) }
  return v
}

/** Signed in as e2efriend. The same password derivation as scripts/e2e-friend.mjs, which makes the account. */
async function signInFriend() {
  const password = `${createHmac('sha256', need('E2E_PASSWORD')).update('vteam-e2e-friend-v1').digest('base64url').slice(0, 28)}Aa1!`
  const supabase = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await supabase.auth.signInWithPassword({ email: process.env.E2E_FRIEND_EMAIL || 'e2efriend@vteamvolleyball.com', password })
  if (error || !data.user) throw new Error(`e2efriend can't sign in (run scripts/e2e-friend.mjs): ${error?.message}`)
  return { supabase, userId: data.user.id }
}

async function createGame(supabase, userId, title) {
  const start = new Date()
  start.setDate(start.getDate() + 2)
  start.setHours(19, 0, 0, 0)
  const { data, error } = await supabase.from('events').insert({
    title,
    description: 'Ephemeral Android e2e fixture: safe to ignore.',
    location: 'E2E Gym',
    event_date: start.toISOString(),
    duration_minutes: 120,
    max_attendees: null,
    created_by: userId,
  }).select('id').single()
  if (error || !data) throw new Error(`create failed: ${error?.message}`)
  return data.id
}

async function cleanup(supabase, userId) {
  const own = await supabase.from('events').delete().eq('created_by', userId).in('title', [TITLE, JOIN_TITLE])
  if (own.error) throw new Error(own.error.message)
  const staleBefore = new Date(Date.now() - STALE_HOURS * 3600_000).toISOString()
  const stale = await supabase.from('events').delete().eq('created_by', userId)
    // The host flow's games too, named by the app when its typing didn't take ("Open Play at Roots").
    .or('title.like."*[e2e*Android*",title.like."Open Play at Roots*"').lt('created_at', staleBefore)
  if (stale.error) throw new Error(stale.error.message)
}

const mode = process.argv[2]
const { supabase, userId } = await usernameSignIn({ url, anonKey: anon, username: need('E2E_USERNAME'), password: need('E2E_PASSWORD') })
await cleanup(supabase, userId)
if (mode === 'create') {
  console.log(`EVENT_ID=${await createGame(supabase, userId, TITLE)}`)
  console.log(`EVENT_TITLE=${TITLE}`)
} else if (mode !== 'delete') {
  console.error('usage: fixture.mjs create|delete')
  process.exit(1)
}

if (process.env.NEW_FLOWS === '1') {
  // Without this account only 08-join-and-leave can't run, so it is said and the rest goes on.
  try {
    const friend = await signInFriend()
    await cleanup(friend.supabase, friend.userId)
    if (mode === 'create') console.log(`JOIN_EVENT_ID=${await createGame(friend.supabase, friend.userId, JOIN_TITLE)}`)
  } catch (e) {
    console.error(`::warning title=No game to join for 08-join-and-leave::${e instanceof Error ? e.message : e}`)
  }
}
