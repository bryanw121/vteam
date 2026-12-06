import { readFileSync } from 'fs'
import { join } from 'path'
import { locateOnOpen } from '../utils/feedRegion'

describe('vteam checks where the device is when it opens (Dec 5 2026)', () => {
  it('asks the first time on a device with no city picked from the list', () => {
    expect(locateOnOpen({ how: null, askedBefore: false, automated: false })).toBe('ask')
  })
  it('never prompts again: later opens only read a location already allowed', () => {
    expect(locateOnOpen({ how: null, askedBefore: true, automated: false })).toBe('silent')
    expect(locateOnOpen({ how: 'device', askedBefore: true, automated: false })).toBe('silent')
  })
  it('leaves a city picked from the list alone', () => {
    expect(locateOnOpen({ how: 'list', askedBefore: false, automated: false })).toBe('skip')
  })
  it('skips automated browsers, whose tests set the city', () => {
    expect(locateOnOpen({ how: null, askedBefore: false, automated: true })).toBe('skip')
    // A location pick still follows the device there (the feed-city flow checks it).
    expect(locateOnOpen({ how: 'device', askedBefore: false, automated: true })).toBe('silent')
  })
  it('the phone apps have a real location module (not the old web-only stub)', () => {
    const src = readFileSync(join(__dirname, '../lib/deviceLocation.ts'), 'utf8')
    expect(src).toMatch(/from 'expo-location'/)
    expect(src).toMatch(/Accuracy\.Low/)
    expect(src).not.toMatch(/Background|requestBackground/)
  })
})
