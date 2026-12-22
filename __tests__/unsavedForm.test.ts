/** Nothing restarts the app over a half-filled form (Dec 21 2026: sunset or an update wiped one while the keyboard was down). */
import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { hasUnsavedForm, setUnsavedForm } from '../lib/unsavedForm'

const root = resolve(__dirname, '..')
const read = (f: string) => readFileSync(join(root, f), 'utf8')
const files = (dir: string): string[] => readdirSync(join(root, dir)).flatMap(n => {
  const p = join(root, dir, n)
  return statSync(p).isDirectory() ? files(relative(root, p)) : /\.tsx$/.test(n) ? [relative(root, p)] : []
})

it('stays set until every form that set it is done', () => {
  setUnsavedForm('a', true)
  setUnsavedForm('b', true)
  setUnsavedForm('a', false)
  expect(hasUnsavedForm()).toBe(true)
  setUnsavedForm('b', false)
  expect(hasUnsavedForm()).toBe(false)
})

it('guard: every restart the app does by itself asks it', () => {
  for (const f of ['lib/staleBuild.ts', 'lib/staleBuild.web.ts', 'lib/appearance.ts']) expect(`${f} ${/typing: .*\|\| hasUnsavedForm\(\)/.test(read(f))}`).toBe(`${f} true`)
})

/** Forms that don't report unsaved work yet. Only shrinks: a new form uses `useLeaveForm`. */
const NOT_YET = ['app/(app)/club/create.tsx', 'components/club/ClubEditForm.tsx']

it('guard: a full-page form uses useLeaveForm', () => {
  const missing = ['app', 'components'].flatMap(files).filter(f => /<FormHeader\b/.test(read(f)) && !/useLeaveForm\(/.test(read(f)))
  expect(missing.sort()).toEqual(NOT_YET)
})
