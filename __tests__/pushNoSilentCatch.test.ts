/**
 * Push code never swallows an error without saying so (Dec 7 2026). Live had no push tokens at
 * all, and every step on the way to one ended in an empty `catch {}`, so nothing said why. A catch
 * in push code records what happened (notePushSetup / track) or is listed here with a reason.
 */
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

const ROOT = join(__dirname, '..')
const PUSH_FILES = [
  ...readdirSync(join(ROOT, 'utils')).filter(f => /^push/i.test(f)).map(f => `utils/${f}`),
  ...readdirSync(join(ROOT, 'components')).filter(f => /^Push/.test(f)).map(f => `components/${f}`),
].filter(f => /\.tsx?$/.test(f))

// file → how many quiet catches it may keep, and why.
const ALLOWED: Record<string, { count: number; why: string }> = {
  'utils/pushNotifications.ts': { count: 2, why: 'subscribeToPushTaps in Expo Go (no push module, nothing to route); forgetWebPushToken on sign-out (signing out must not fail over it)' },
  'utils/pushNotifications.web.ts': { count: 1, why: 'forgetWebPushToken on sign-out: signing out must not fail over it' },
}

function quietCatches(src: string): number {
  // A catch whose body is empty or only comments.
  const re = /catch\s*(\([^)]*\))?\s*\{(\s*(\/\/[^\n]*|\/\*[\s\S]*?\*\/))*\s*\}|\.catch\(\s*\(\)\s*=>\s*\{(\s*(\/\/[^\n]*|\/\*[\s\S]*?\*\/))*\s*\}\s*\)/g
  return (src.match(re) ?? []).length
}

it('finds the push files', () => {
  expect(PUSH_FILES).toEqual(expect.arrayContaining(['utils/pushNotifications.ts']))
})

it('no push code swallows an error silently', () => {
  const over = PUSH_FILES
    .map(f => ({ f, n: quietCatches(readFileSync(join(ROOT, f), 'utf8')), allowed: ALLOWED[f]?.count ?? 0 }))
    .filter(x => x.n > x.allowed)
    .map(x => `${x.f}: ${x.n} quiet catch(es), allowed ${x.allowed}`)
  expect(over).toEqual([])
})
