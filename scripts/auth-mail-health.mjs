#!/usr/bin/env node
/**
 * Auth email watch (Dec 12 2026). Until then live sent sign-up, sign-in-code and
 * reset emails through Supabase's built-in mailer, which only delivers to the
 * Supabase team and at 2 an hour: real players never got their confirm email.
 * Live now sends through Resend SMTP as support@vteamvolleyball.com. If that
 * setting is ever reset (Supabase falls back to its own mailer) or Resend starts
 * refusing mail, players silently can't sign up again.
 *
 * Every 6 hours (auth-mail-health.yml) this reads live's auth logs for the last
 * window through the Management API and fails when:
 * - any mail.send came from an address other than EXPECTED_FROM, or
 * - any auth log line reports an error sending mail (SMTP refused, timed out…).
 * A failed run is the alert (GitHub emails the repo owner), like job-health.
 *
 *   node scripts/auth-mail-health.mjs                 live, last 6 hours
 *   node scripts/auth-mail-health.mjs --hours 24
 * Needs SUPABASE_ACCESS_TOKEN; without it the run is skipped with a notice.
 */
import { appendFileSync } from 'node:fs'

export const PROJECT_REF = 'rmelsdqgrpfjzqisycdl'
export const EXPECTED_FROM = 'support@vteamvolleyball.com'

const MAIL_ERROR = /(smtp|sending (confirmation|magic link|recovery|email change|reauthentication|invite)?\s*(e-?mail|mail)|mail\.send).*(error|fail|refused|timeout)|(error|fail).*(smtp|e-?mail)/i

/** Parses one auth log event_message (JSON) or returns null. */
function parse(message) {
  try { return JSON.parse(message) } catch { return null }
}

/** Judges auth log rows ({ timestamp, event_message }). Returns { ok, sends, problems[] }. */
export function judgeAuthMail(rows, expectedFrom = EXPECTED_FROM) {
  const problems = []
  let sends = 0
  for (const row of rows) {
    const e = parse(row.event_message)
    if (!e) continue
    if (e.msg === 'mail.send' || e.event === 'mail.send') {
      sends++
      const from = String(e.mail_from ?? '').toLowerCase()
      if (from !== expectedFrom.toLowerCase()) {
        problems.push(`${row.timestamp}: ${e.mail_type ?? 'email'} sent from ${from || 'an unknown address'}, not ${expectedFrom} (custom SMTP off?)`)
      }
      continue
    }
    const level = String(e.level ?? '').toLowerCase()
    const text = [e.msg, e.error, e.err].filter(Boolean).join(' ')
    if ((level === 'error' || level === 'warning') && MAIL_ERROR.test(text)) {
      problems.push(`${row.timestamp}: ${text.slice(0, 200)}`)
    }
  }
  return { ok: problems.length === 0, sends, problems }
}

export function renderSummary({ ok, sends, problems }, hours) {
  const head = ok ? `✅ Auth email: ${sends} sent in the last ${hours} h, all from ${EXPECTED_FROM}` : `❌ Auth email: ${problems.length} problem(s) in the last ${hours} h`
  return [`## ${head}`, '', ...problems.map((p) => `- ${p}`), ''].join('\n')
}

async function main() {
  const hoursArg = process.argv.indexOf('--hours')
  const hours = hoursArg > 0 ? Number(process.argv[hoursArg + 1]) : 6
  const token = process.env.SUPABASE_ACCESS_TOKEN
  if (!token) {
    console.log('::notice::No SUPABASE_ACCESS_TOKEN: auth email check skipped.')
    return
  }
  const end = new Date()
  const start = new Date(end.getTime() - hours * 3600_000)
  const sql = "select timestamp, event_message from auth_logs where regexp_contains(lower(event_message), 'mail|smtp') order by timestamp desc limit 1000"
  const qs = new URLSearchParams({ sql, iso_timestamp_start: start.toISOString(), iso_timestamp_end: end.toISOString() })
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/analytics/endpoints/logs.all?${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`logs query failed: HTTP ${res.status}`)
  const body = await res.json()
  if (body.error) throw new Error(`logs query failed: ${JSON.stringify(body.error).slice(0, 300)}`)
  const result = judgeAuthMail(body.result ?? [])
  const summary = renderSummary(result, hours)
  console.log(summary)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary)
  if (!result.ok) process.exit(1)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => { console.error(err.message); process.exit(1) })
}
