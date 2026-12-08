import * as fs from 'fs'
import * as path from 'path'
import { APP_NAME } from '../constants/copy'

const ROOT = path.resolve(__dirname, '..')
const SCAN_DIRS = ['app', 'components', 'constants', 'utils', 'hooks', 'lib', 'api', 'widgets']

/**
 * Matches standalone "vteam" / "VTeam" / "Vteam" as a word in user-facing copy,
 * excluding domains (`vteamvolleyball.com`), storage keys (`vteam.foo`), CSS/DOM
 * slugs (`vteam-foo`), filenames, and code identifiers (`notOnVteam`).
 */
const HARDCODED_NAME_RE = /(?<![A-Za-z0-9_./:-])\b(?:vteam|VTeam|Vteam)\b(?![A-Za-z0-9_./:-])/

/** Non-user-facing lines explicitly allowed to contain the lowercase token. */
const ALLOWLIST: Array<{ file: string; match: RegExp }> = [
  { file: 'constants/copy.ts', match: /^export const APP_NAME =/ },
  { file: 'constants/navigation.ts', match: /^\s*key:\s*'vteam',?$/ },
  { file: 'api/_lib/forecast.ts', match: /vteamvolleyball\.com/ },
  { file: 'utils/venmo.ts', match: /MEMO_SUFFIX/ },
]

function walk(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full)
  }
  return out
}

function stripComments(source: string): string[] {
  let inBlock = false
  return source.split('\n').map(line => {
    let out = ''
    let i = 0
    while (i < line.length) {
      if (inBlock) {
        const end = line.indexOf('*/', i)
        if (end === -1) return out
        inBlock = false
        i = end + 2
        continue
      }
      if (line[i] === '/' && line[i + 1] === '*') {
        inBlock = true
        i += 2
        continue
      }
      if (line[i] === '/' && line[i + 1] === '/') break
      out += line[i++]
    }
    return out
  })
}

describe('app name consistency (#420)', () => {
  it('app.json and public/manifest.webmanifest match APP_NAME', () => {
    const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'))
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8'))

    expect(appJson.expo.name).toBe(APP_NAME)
    expect(appJson.expo.web.name).toBe(APP_NAME)
    expect(appJson.expo.web.shortName).toBe(APP_NAME)
    expect(manifest.name).toBe(APP_NAME)
    expect(manifest.short_name).toBe(APP_NAME)
  })

  it('has no hardcoded vteam / VTeam spelling in user-facing source files', () => {
    const violations: string[] = []
    for (const dir of SCAN_DIRS) {
      const fullDir = path.join(ROOT, dir)
      if (!fs.existsSync(fullDir)) continue
      for (const file of walk(fullDir)) {
        const rel = path.relative(ROOT, file).replace(/\\/g, '/')
        const lines = stripComments(fs.readFileSync(file, 'utf8'))
        lines.forEach((line, idx) => {
          const trimmed = line.trim()
          if (!trimmed || trimmed.startsWith('import ') || trimmed.startsWith('export type ')) return
          if (!HARDCODED_NAME_RE.test(line)) return
          if (ALLOWLIST.some(a => a.file === rel && a.match.test(line))) return
          violations.push(`${rel}:${idx + 1}: ${trimmed}`)
        })
      }
    }
    expect(violations).toEqual([])
  })
})
