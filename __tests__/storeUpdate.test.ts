/** The App Store nudge and the update screen's destination (Dec 12 2026). */
import { parseStoreLookup, storeUpdate } from '../utils/appVersion'

jest.mock('../constants/appStores', () => ({ APP_STORE_URL: null }))
// eslint-disable-next-line import/first
import { updateDestination } from '../components/UpdateRequiredScreen'

const listing = { version: '1.2.0', url: 'https://apps.apple.com/us/app/vteam-volleyball/id6843141800' }

describe('storeUpdate', () => {
  it('nudges only when the store is ahead of this install', () => {
    expect(storeUpdate('1.1.0', listing, null)).toEqual(listing)
    expect(storeUpdate('1.2.0', listing, null)).toBeNull()
    expect(storeUpdate('1.3.0', listing, null)).toBeNull()
  })
  it('stays hidden after ✕ until a newer version than the one dismissed', () => {
    expect(storeUpdate('1.1.0', listing, '1.2.0')).toBeNull()
    expect(storeUpdate('1.1.0', { ...listing, version: '1.3.0' }, '1.2.0')).toEqual({ ...listing, version: '1.3.0' })
  })
  it('nothing before the app is listed or when the lookup failed', () => {
    expect(storeUpdate('1.0.0', null, null)).toBeNull()
    expect(storeUpdate('1.0.0', undefined, null)).toBeNull()
  })
})

describe('parseStoreLookup', () => {
  it('reads the version and App Store page', () => {
    expect(parseStoreLookup({ resultCount: 1, results: [{ version: '1.2.0', trackViewUrl: listing.url }] })).toEqual(listing)
  })
  it('an unlisted app, junk, or a page off apps.apple.com is nothing', () => {
    expect(parseStoreLookup({ resultCount: 0, results: [] })).toBeNull()
    expect(parseStoreLookup(null)).toBeNull()
    expect(parseStoreLookup({ results: [{ version: 1, trackViewUrl: listing.url }] })).toBeNull()
    expect(parseStoreLookup({ results: [{ version: '1.2.0', trackViewUrl: 'https://evil.example/app' }] })).toBeNull()
  })
})

describe('updateDestination', () => {
  it("app_config's store link wins", () => {
    expect(updateDestination('https://apps.apple.com/app/id1', 'ios')).toEqual({ url: 'https://apps.apple.com/app/id1', hint: 'Takes you to the App Store' })
  })
  it('before the listing, iPhone testers go to TestFlight; Android has nowhere to go yet', () => {
    expect(updateDestination(null, 'ios')).toEqual({ url: 'itms-beta://', hint: 'Opens TestFlight' })
    expect(updateDestination(null, 'android')).toBeNull()
  })
})
