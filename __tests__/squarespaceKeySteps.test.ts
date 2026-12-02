import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { PAY_SETTINGS_COPY, SQS_KEY_MENU } from '../constants/paySettingsCopy'

// Squarespace keeps API keys under Settings → Advanced → Developer API Keys, and only on the
// Commerce Advanced plan (developers.squarespace.com). The app first said "Settings → Developer
// API keys", which a host can't find. The path lives in one constant so it can't drift again.
const ROOTS = ['app', 'components', 'hooks', 'constants', 'utils', 'lib']
const files = (dir: string): string[] => readdirSync(dir).flatMap(f => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : []
})

it('names the Developer API Keys menu only through SQS_KEY_MENU', () => {
  const stray = ROOTS.flatMap(files).filter(f => !f.endsWith('paySettingsCopy.ts') && /Developer API key/i.test(readFileSync(f, 'utf8')))
  expect(stray).toEqual([])
  expect(SQS_KEY_MENU).toBe('Settings → Advanced → Developer API Keys')
})

it('tells the host which plan the key needs and that it is shown once', () => {
  expect(PAY_SETTINGS_COPY.plan).toMatch(/Commerce Advanced/)
  expect(PAY_SETTINGS_COPY.steps.join(' ')).toMatch(/shows it once/)
})
