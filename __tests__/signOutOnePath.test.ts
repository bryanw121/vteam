import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'

/**
 * Signing out goes through hooks/useSignOut, which first stops this browser's web pushes (else the
 * next person on the device gets the last one's). Dec 4 2026: Sign out moved from Account to the
 * bottom of Profile; a second hand-written sign-out could skip that step. Scoped sign-outs (other
 * devices after a password reset, the local one after deleting the account) are allowed.
 */
const ROOT = join(__dirname, '..')
const DIRS = ['app', 'components', 'hooks', 'lib', 'utils', 'contexts']
const ALLOWED = new Set(['hooks/useSignOut.ts'])

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

it('every full sign-out goes through useSignOut', () => {
  const found = DIRS.flatMap((d) => files(join(ROOT, d)))
    .map((p) => p.slice(ROOT.length + 1))
    .filter((p) => !ALLOWED.has(p) && /auth\.signOut\(\s*\)/.test(readFileSync(join(ROOT, p), 'utf8')))
  expect(found).toEqual([])
})

it('Profile ends with Sign out, and Account no longer has it', () => {
  const profile = readFileSync(join(ROOT, 'app/(app)/(tabs)/(main)/profile/index.tsx'), 'utf8')
  expect(profile).toMatch(/<SignOutRow \/>/)
  const account = readFileSync(join(ROOT, 'app/(app)/(tabs)/settings/account.tsx'), 'utf8')
  expect(account).not.toMatch(/Sign out/)
})
