/**
 * TEMPORARY (removed before merge): walks "send a game in chat" on the vteam beta database with
 * two fresh test accounts, on a phone and a desktop, and saves screenshots for Bryan.
 * Run in CI only (the workspace can't reach Supabase): node scripts/uat/send-game-flow.mjs <dist> <out>
 */
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'
import fs from 'node:fs'
import { spawn } from 'node:child_process'

const [dist = 'dist-beta', out = 'uat-shots'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const cfg = JSON.parse(fs.readFileSync('constants/betaSite.json', 'utf8'))
const stamp = Date.now().toString(36)
const pw = 'Uat-' + Math.random().toString(36).slice(2, 10) + '!9'

async function account(name, first) {
  const db = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: false } })
  const email = `claude.${name}.${stamp}@vteam-test.dev`
  const { data, error } = await db.auth.signUp({ email, password: pw, options: { data: { username: `${name}${stamp}`, first_name: first, last_name: 'Test', terms_version: 1 } } })
  if (error) throw error
  if (!data.session) throw new Error('no session after sign-up')
  await db.from('profiles').update({ first_name: first, last_name: 'Test' }).eq('id', data.user.id)
  // A new account would be sent to setup, offered push and the tour first: mark those seen.
  const seen = ['player-setup-v1', 'push-ask-v1', 'tour-intro-done']
  const up = await db.from('user_settings').upsert({ user_id: data.user.id, seen_banners: seen }, { onConflict: 'user_id' })
  if (up.error) console.warn('user_settings', up.error.message)
  return { db, id: data.user.id, email }
}

const a = await account('uata', 'Avery')
const b = await account('uatb', 'Blake')
const c = await account('uatc', 'Casey')
const when = new Date(Date.now() + 3 * 86400e3); when.setUTCHours(0, 30, 0, 0)
const { data: ids, error } = await a.db.rpc('save_event', {
  p_edit_id: null,
  p_event: { title: 'Sand 6s at Zilker', description: 'Demo game for the send-in-chat check.', location: 'Zilker Park Sand Courts', duration_minutes: 120, max_attendees: 12, price: null, requires_approval: false, surface: 'sand', club_id: null },
  p_dates: [when.toISOString()], p_tag_ids: [],
})
if (error) throw error
const eventId = ids[0]
for (const other of [b, c]) {
  const conv = await a.db.rpc('find_or_create_dm', { other_user_id: other.id })
  if (conv.error) throw conv.error
  await a.db.from('messages').insert({ conversation_id: conv.data, sender_id: a.id, content: 'you playing this weekend?' })
  await other.db.from('messages').insert({ conversation_id: conv.data, sender_id: other.id, content: 'maybe, where at' })
}
console.log('event', eventId)

const server = spawn('npx', ['serve', dist, '-l', '4710', '--no-clipboard'], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 4000))
const BASE = 'http://localhost:4710'
const browser = await chromium.launch()

async function signedIn(email, viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: viewport.width < 600, isMobile: viewport.width < 600 })
  const page = await ctx.newPage()
  await page.goto(`${BASE}/login`)
  await page.getByTestId('login-identifier').fill(email)
  await page.getByTestId('login-password').fill(pw)
  await page.getByTestId('login-submit').click()
  await page.waitForTimeout(3000)
  return { ctx, page }
}
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` })

for (const [tag, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 860 }]]) {
  const sender = await signedIn(a.email, viewport)
  const p = sender.page
  await p.goto(`${BASE}/event/${eventId}`)
  await p.getByTestId('event-share-button').waitFor({ timeout: 30000 })
  await p.waitForTimeout(1500)
  await shot(p, `${tag}-0-game`)
  await p.getByTestId('event-share-button').click()
  await p.getByTestId('send-game-faces').waitFor({ timeout: 20000 })
  await p.waitForTimeout(800)
  await shot(p, `${tag}-1-send-sheet`)
  await p.getByTestId('send-game-search').fill('Casey')
  await p.waitForTimeout(800)
  await shot(p, `${tag}-2-search`)
  await p.getByTestId('send-game-search').fill('')
  await p.waitForTimeout(400)
  await p.getByRole('checkbox', { name: /Blake/ }).first().click()
  await p.getByRole('checkbox', { name: /Casey/ }).first().click()
  await p.getByTestId('send-game-note').fill(tag === 'phone' ? 'Need 2 more, you in?' : 'Sending from my laptop')
  await p.waitForTimeout(300)
  await shot(p, `${tag}-3-picked`)
  await p.getByTestId('send-game-send').click()
  await p.waitForTimeout(2500)
  await shot(p, `${tag}-4-sent-toast`)
  await sender.ctx.close()

  const reader = await signedIn(b.email, viewport)
  const r = reader.page
  const { data: conv } = await b.db.rpc('find_or_create_dm', { other_user_id: a.id })
  await r.goto(`${BASE}/chat/${conv}`)
  await r.getByTestId('chat-game-card').last().waitFor({ timeout: 30000 })
  await r.waitForTimeout(1200)
  await shot(r, `${tag}-5-card-in-chat`)
  if (tag === 'phone') {
    await r.getByTestId('chat-game-action').last().click()
    await r.getByTestId('chat-game-status').last().waitFor({ timeout: 20000 })
    await r.waitForTimeout(800)
    await shot(r, `${tag}-6-joined`)
  }
  await r.goto(`${BASE}/chat`)
  await r.waitForTimeout(2500)
  await shot(r, `${tag}-7-chat-list`)
  await reader.ctx.close()
}

// Clean up: the game (its messages keep their text), and nothing else is left that matters.
await a.db.from('events').delete().eq('id', eventId)
await browser.close()
server.kill()
console.log('done')
