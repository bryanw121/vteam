import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { SHEET_DISMISS_DISTANCE, SHEET_DISMISS_VELOCITY, SHEET_DRAG_START, sheetOffset, shouldDismissSheet, startsSheetDrag } from '../utils/sheetDrag'

describe('dragging a sheet down', () => {
  it('claims a downward, mostly vertical move and nothing else', () => {
    expect(startsSheetDrag(0, SHEET_DRAG_START + 1)).toBe(true)
    expect(startsSheetDrag(0, SHEET_DRAG_START)).toBe(false) // a tap's wobble
    expect(startsSheetDrag(0, -20)).toBe(false) // up
    expect(startsSheetDrag(30, 10)).toBe(false) // sideways
  })

  it('follows the finger down, never up past where it opened', () => {
    expect(sheetOffset(40)).toBe(40)
    expect(sheetOffset(-40)).toBe(0)
  })

  it('closes when dragged far or flicked fast, else springs back', () => {
    expect(shouldDismissSheet(SHEET_DISMISS_DISTANCE, 0)).toBe(true)
    expect(shouldDismissSheet(20, SHEET_DISMISS_VELOCITY)).toBe(true)
    expect(shouldDismissSheet(20, 0.1)).toBe(false)
    expect(shouldDismissSheet(2, 2)).toBe(false)
  })
})

/**
 * Nov 30 2026: every sheet drew a grab bar, and dragging it did nothing. The bar is drawn only by
 * `SheetGrabber`, whose props come from `useSheetDrag`, so a bar can't show up without the drag.
 */
describe('a grab bar always drags (SheetGrabber is the only one)', () => {
  const ROOT = resolve(__dirname, '..')
  const files: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(name)) files.push(p)
    }
  }
  for (const dir of ['app', 'components', 'hooks']) walk(join(ROOT, dir))

  it('no other file draws the bar', () => {
    const offenders = files
      .map(f => [relative(ROOT, f), readFileSync(f, 'utf8')] as const)
      .filter(([f]) => f !== join('components', 'ui', 'SheetGrabber.tsx'))
      .filter(([, src]) => /shared\.sheetHandle\b|width:\s*36,\s*height:\s*4\b/.test(src))
      .map(([f]) => f)
    expect(offenders).toEqual([])
  })

  it('every SheetGrabber gets its props from useSheetDrag', () => {
    const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    const users = files
      .map(f => [relative(ROOT, f), code(readFileSync(f, 'utf8'))] as const)
      .filter(([f, src]) => f !== join('components', 'ui', 'SheetGrabber.tsx') && /<SheetGrabber\b/.test(src))
    expect(users.length).toBeGreaterThan(0)
    for (const [f, src] of users) {
      expect([f, /useSheetDrag\(/.test(src) && /\{\.\.\.\w+\.grabProps\}/.test(src)]).toEqual([f, true])
    }
  })
})
