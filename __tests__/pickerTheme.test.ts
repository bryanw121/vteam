/**
 * Dec 5 2026: in dark mode the host form's date and time were black on the dark card, because
 * the native picker was pinned to `themeVariant="light"`. Every native picker follows the app's
 * scheme (`colorScheme` from constants/theme), never a fixed light or dark.
 */
import fs from 'fs'
import path from 'path'

const ROOTS = ['app', 'components']

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return files(p)
    return /\.tsx?$/.test(e.name) ? [p] : []
  })
}

const root = path.join(__dirname, '..')
const all = ROOTS.flatMap(r => files(path.join(root, r)))

describe('native pickers follow the app scheme', () => {
  it('no picker pins themeVariant to light or dark', () => {
    const pinned = all.filter(f => /themeVariant\s*=\s*["'{]\s*['"]?(light|dark)/.test(fs.readFileSync(f, 'utf8')))
    expect(pinned.map(f => path.relative(root, f))).toEqual([])
  })

  it('every DateTimePicker passes themeVariant', () => {
    const missing = all.filter(f => {
      const src = fs.readFileSync(f, 'utf8')
      const pickers = src.match(/<DateTimePicker\b[\s\S]*?\/>/g) ?? []
      return pickers.some(p => !/themeVariant=\{colorScheme\}/.test(p))
    })
    expect(missing.map(f => path.relative(root, f))).toEqual([])
  })
})
