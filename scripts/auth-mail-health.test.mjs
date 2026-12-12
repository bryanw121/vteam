import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judgeAuthMail, renderSummary, EXPECTED_FROM } from './auth-mail-health.mjs'

const row = (obj, timestamp = '2026-12-12T21:05:29Z') => ({ timestamp, event_message: JSON.stringify(obj) })
const send = (from, type = 'confirmation') => row({ event: 'mail.send', msg: 'mail.send', level: 'info', mail_from: from, mail_type: type })

test('mail from the Resend sender passes', () => {
  const r = judgeAuthMail([send(EXPECTED_FROM), send('Support@VteamVolleyball.com', 'recovery')])
  assert.equal(r.ok, true)
  assert.equal(r.sends, 2)
})

test("Supabase's built-in mailer (the Dec 12 problem) fails", () => {
  const r = judgeAuthMail([send('noreply@mail.app.supabase.io')])
  assert.equal(r.ok, false)
  assert.match(r.problems[0], /noreply@mail\.app\.supabase\.io/)
})

test('an SMTP error fails', () => {
  const r = judgeAuthMail([row({ level: 'error', msg: '500: Error sending confirmation email', error: 'gomail: could not send email 1: 550 domain not verified' })])
  assert.equal(r.ok, false)
})

test('ordinary auth lines and unparseable rows are ignored', () => {
  const r = judgeAuthMail([
    row({ level: 'info', msg: 'request completed', path: '/signup' }),
    row({ level: 'info', msg: 'env GOTRUE_RATE_LIMIT_EMAIL_SENT changed' }),
    row({ level: 'error', msg: 'invalid refresh token' }),
    { timestamp: 'x', event_message: 'not json' },
  ])
  assert.deepEqual(r, { ok: true, sends: 0, problems: [] })
})

test('summary names the problems', () => {
  const text = renderSummary(judgeAuthMail([send('noreply@mail.app.supabase.io')]), 6)
  assert.match(text, /❌/)
  assert.match(text, /custom SMTP off/)
})
