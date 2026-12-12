import { supabase } from '../../lib/supabase'
import type { AuthError } from '@supabase/supabase-js'

/**
 * Sign-in, sign-up and password reset's Supabase calls (refactor 2/12, ideas/refactor-plan.md).
 *
 * Unlike the table calls in other api modules, the auth calls hand back Supabase's own `error`
 * instead of throwing: the screens word each one differently (a 429's message, "already
 * registered", the email-enumeration guard), so they need the error's status, code and message.
 */

/** What the link that opened the app said about password recovery (#223), read once at start (lib/supabase.ts). */
export { recoveryLinkAtStart } from '../../lib/supabase'

/** Email and password sign-in. Returns Supabase's error, or null when signed in. */
export async function signInWithEmail(email: string, password: string): Promise<AuthError | null> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  return error
}

/**
 * Whether a (lower-cased) username is taken. Usernames are stored lower-case, so an exact match
 * is enough. A failed read counts as free: sign-up itself is the final check.
 */
export async function isUsernameTaken(username: string): Promise<boolean> {
  const { data } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle()
  return !!data
}

/** Creates the account; `meta` becomes the auth user's metadata (the profile trigger reads it). */
export function signUpWithEmail(email: string, password: string, meta: Record<string, string>) {
  return supabase.auth.signUp({ email, password, options: { data: meta } })
}

/** Writes the names onto the new profile row, in case the trigger didn't. Best effort: errors are ignored. */
export async function saveProfileNames(userId: string, firstName: string, lastName: string): Promise<void> {
  await supabase.from('profiles')
    .update({ first_name: firstName, last_name: lastName })
    .eq('id', userId)
}

/**
 * Calls `onReady` once the recovery link has signed the device in: on the PASSWORD_RECOVERY or
 * SIGNED_IN event, or right away when a session already exists. Returns the unsubscribe.
 */
export function watchRecoverySession(onReady: () => void): () => void {
  const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
    if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') onReady()
  })
  // The session may already exist (the client signed in before this mounted).
  void supabase.auth.getSession().then(({ data: { session } }) => { if (session) onReady() })
  return () => subscription.unsubscribe()
}

/** Sets the new password (throws on failure), then signs out every other device; that part is best effort. */
export async function setNewPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
  // Whoever had the old password is signed out everywhere else.
  await supabase.auth.signOut({ scope: 'others' }).catch(() => {})
}
