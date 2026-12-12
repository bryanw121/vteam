import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

/**
 * App Review guideline 2.2 rejects apps that present themselves as betas. The
 * iPhone app hides the BETA tag through SHOW_BETA_TAG (utils/betaTag.ts). This
 * fails when a native screen shows the word BETA without going through it, so a
 * new tag can't slip back into the iPhone build. Web-only files (.web.tsx) may
 * show it: the web is not reviewed by Apple.
 */

const ROOT = join(__dirname, '..')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx$/.test(name) && !/\.web\.tsx$/.test(name) ? [p] : []
  })
}

describe('BETA tag on iPhone', () => {
  it('every native BETA tag is behind SHOW_BETA_TAG', () => {
    const offenders = [...files(join(ROOT, 'app')), ...files(join(ROOT, 'components'))]
      .filter(p => />\s*BETA\s*</.test(readFileSync(p, 'utf8')))
      .filter(p => !readFileSync(p, 'utf8').includes('SHOW_BETA_TAG'))
      .map(p => relative(ROOT, p))
    expect(offenders).toEqual([])
  })

  it('is hidden on iOS and shown elsewhere', () => {
    jest.isolateModules(() => {
      jest.doMock('react-native', () => ({ Platform: { OS: 'ios' } }))
      expect(require('../utils/betaTag').SHOW_BETA_TAG).toBe(false)
    })
    jest.isolateModules(() => {
      jest.doMock('react-native', () => ({ Platform: { OS: 'android' } }))
      expect(require('../utils/betaTag').SHOW_BETA_TAG).toBe(true)
    })
  })
})
