// The phone app's first second (Dec 6 2026): the launch screen was black (the old top-level
// `splash` key no longer reached the native project), and a light/dark switch on the phone
// left the app in the old scheme until it was killed.
import fs from 'fs'
import path from 'path'
import { lightColors, darkColors } from '../constants/theme'
import { shouldFollowDevice, FOLLOW_RELOAD_GUARD_MS } from '../utils/appearanceFollow'

const root = path.join(__dirname, '..')
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo

describe('native launch screen', () => {
  const entry = (app.plugins as unknown[]).find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [string, any] | undefined

  it('is configured through the expo-splash-screen plugin, not the legacy splash key', () => {
    expect(entry).toBeDefined()
    expect(app.splash).toBeUndefined()
  })

  it('uses the page colour of each theme, so the app splash takes over without a flash', () => {
    const cfg = entry![1]
    expect(cfg.backgroundColor.toLowerCase()).toBe(lightColors.background.toLowerCase())
    expect(cfg.dark?.backgroundColor?.toLowerCase()).toBe(darkColors.background.toLowerCase())
    for (const img of [cfg.image, cfg.dark?.image]) expect(fs.existsSync(path.join(root, img))).toBe(true)
  })
})

describe('following the phone\'s light/dark switch', () => {
  const base = { pref: 'system' as const, loaded: 'light' as const, device: 'dark', startDevice: 'light', active: true, typing: false, now: 1_000_000, lastReloadAt: null }

  it('restarts when the device scheme differs from the one the run was built with', () => {
    expect(shouldFollowDevice(base)).toBe(true)
  })
  it('stays put when they match, or the device answers nothing useful', () => {
    expect(shouldFollowDevice({ ...base, device: 'light' })).toBe(false)
    expect(shouldFollowDevice({ ...base, device: null })).toBe(false)
  })
  it('only for Match device', () => {
    expect(shouldFollowDevice({ ...base, pref: 'light' })).toBe(false)
    expect(shouldFollowDevice({ ...base, pref: 'dark', loaded: 'dark', device: 'light' })).toBe(false)
  })
  it('never in the background or while someone is typing', () => {
    expect(shouldFollowDevice({ ...base, active: false })).toBe(false)
    expect(shouldFollowDevice({ ...base, typing: true })).toBe(false)
  })
  it('never when the phone has not switched since this run started', () => {
    expect(shouldFollowDevice({ ...base, startDevice: 'dark' })).toBe(false)
  })
  it('never twice within the guard, so a wrong report can\'t loop', () => {
    expect(shouldFollowDevice({ ...base, lastReloadAt: base.now - 5_000 })).toBe(false)
    expect(shouldFollowDevice({ ...base, lastReloadAt: base.now - FOLLOW_RELOAD_GUARD_MS - 1 })).toBe(true)
  })
  it('is started on native at launch, after the scheme is set, and never on web', () => {
    const init = fs.readFileSync(path.join(root, 'lib/colorSchemeInit.ts'), 'utf8')
    expect(init).toMatch(/require\('\.\/appearance'\)\.startAppearanceFollow\(\)/)
    expect(init.indexOf('__vteamColorScheme')).toBeLessThan(init.indexOf('startAppearanceFollow'))
    expect(fs.readFileSync(path.join(root, 'lib/colorSchemeInit.web.ts'), 'utf8')).not.toMatch(/startAppearanceFollow/)
  })
})
