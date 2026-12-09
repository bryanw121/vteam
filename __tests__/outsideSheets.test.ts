import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'
import { listedFrom } from '../utils/outsideSession'

/**
 * #624: the venue-session sheet and the tournament / league sheet drifted apart (icons, order,
 * Hide on one only). Both now draw their facts with `FactRow` from components/ui and order their
 * actions the same way: Find a team (programs), Hide, then Share last.
 */
const ROOT = join(__dirname, '..')
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8')
const SHEETS = { session: 'components/events/OutsideSessionSheet.tsx', program: 'components/programs/ProgramSheet.tsx' }

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []
  })
}

test('no component outside components/ui defines its own sheet row', () => {
  const offenders = files(join(ROOT, 'components'))
    .filter(f => !relative(ROOT, f).startsWith('components/ui/'))
    .filter(f => /function (SheetRow|FactRow)\b/.test(readFileSync(f, 'utf8')))
    .map(f => relative(ROOT, f))
  expect(offenders).toEqual([])
})

test('both outside sheets draw their facts with FactRow', () => {
  for (const f of Object.values(SHEETS)) {
    const src = read(f)
    expect(src).toMatch(/<FactRow icon="calendar"/)
    expect(src).toMatch(/<FactRow icon="location" color=\{theme\.colors\.cool\}/)
    expect(src).not.toMatch(/SheetRow/)
  }
})

test('actions: Find a team, then Hide, then Share last, on both sheets', () => {
  const order = (f: string, ids: string[]) => {
    const src = read(f)
    const block = src.slice(src.indexOf('testID="outside-sheet-actions"'))
    const at = ids.map(id => block.indexOf(`testID="${id}"`))
    expect(at.every(i => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  }
  order(SHEETS.session, ['outside-session-hide', 'outside-session-share'])
  order(SHEETS.program, ['program-sheet-find-team', 'program-sheet-hide', 'program-sheet-share'])
})

test('one footer line for both: where it is listed and when it was checked', () => {
  expect(listedFrom('https://aces.org/signup', '2026-12-08T15:00:00Z', '2026-12-08')).toBe('Listed on aces.org · checked today')
  expect(listedFrom('https://www.aces.org/x', '2026-12-06', '2026-12-08')).toMatch(/checked 2 days ago$/)
  expect(listedFrom(null, null, '2026-12-08', 'Listed by ACES')).toBe('Listed by ACES')
})
