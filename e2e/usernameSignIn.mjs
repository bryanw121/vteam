/**
 * Signs plain Node scripts in as the e2e account the way the app does: the
 * login-with-username function. Clients can't resolve a username to an email
 * (get_email_by_username is service-role only since Oct 28 2026).
 */
import { createClient } from '@supabase/supabase-js'

const ATTEMPTS = 3

export async function usernameSignIn({ url, anonKey, username, password, waitMs = 3000 }) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${url}/functions/v1/login-with-username`, {
        method: 'POST',
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.access_token) {
        const error = new Error(`sign-in failed: ${res.status} ${body?.error ?? ''}`)
        // A refusal stays a refusal, and each one counts toward the account's lockout.
        throw Object.assign(error, { refused: res.status >= 400 && res.status < 500 })
      }
      const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
      const { data, error } = await supabase.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token })
      if (error || !data.user) throw new Error(`sign-in failed: ${error?.message ?? 'no user'}`)
      return { supabase, userId: data.user.id }
    } catch (e) {
      if (e?.refused || attempt >= ATTEMPTS) throw e
      await new Promise(r => setTimeout(r, waitMs * attempt))
    }
  }
}
