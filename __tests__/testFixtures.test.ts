import { isTestFixtureTitle } from '../utils/testFixtures'

describe('isTestFixtureTitle (#542)', () => {
  it('knows the suites\' rows', () => {
    expect(isTestFixtureTitle('[e2e r47561895746-1] Scroll 1')).toBe(true)
    expect(isTestFixtureTitle('[e2e ios-r47580191536-1] Android open play')).toBe(true)
    expect(isTestFixtureTitle('[int abc123] Club')).toBe(true)
  })
  it('leaves real games alone', () => {
    expect(isTestFixtureTitle('Saturday Open Gym')).toBe(false)
    expect(isTestFixtureTitle('Open play [e2e]')).toBe(false)
    expect(isTestFixtureTitle(null)).toBe(false)
  })
})
