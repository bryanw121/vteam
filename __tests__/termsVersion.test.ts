import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { TERMS_VERSION, TERMS_MARKDOWN, PRIVACY_MARKDOWN } from '../constants/legal'

/**
 * Google sign-in can't send the Terms version, so `handle_new_user` stores a
 * fallback literal. When TERMS_VERSION moves without a migration, every Google
 * sign-up records Terms it never saw. This fails until the newest migration
 * that defines handle_new_user falls back to TERMS_VERSION, and until both
 * documents show the date the version names.
 */

const dir = join(__dirname, '..', 'supabase', 'migrations')

function latestHandleNewUser(): { file: string; sql: string } {
  const files = readdirSync(dir)
    .filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql'))
    .sort()
  for (let i = files.length - 1; i >= 0; i--) {
    const sql = readFileSync(join(dir, files[i]), 'utf8')
    if (/create or replace function public\.handle_new_user\(\)/i.test(sql)) return { file: files[i], sql }
  }
  throw new Error('no migration defines public.handle_new_user()')
}

const shown = (version: string) =>
  new Date(`${version}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) // wall clock: a fixed date, not a time

describe('Terms version', () => {
  it('the sign-up trigger falls back to TERMS_VERSION', () => {
    const { file, sql } = latestHandleNewUser()
    const fallback = sql.match(/'terms_version', 32\), ''\), '([0-9-]+)'\)/)?.[1]
    expect({ file, fallback }).toEqual({ file, fallback: TERMS_VERSION })
  })

  it('both documents show the effective date TERMS_VERSION names', () => {
    const date = shown(TERMS_VERSION)
    expect(TERMS_MARKDOWN).toContain(`**Effective date:** ${date}`)
    expect(PRIVACY_MARKDOWN).toContain(`**Effective date:** ${date}`)
  })
})
