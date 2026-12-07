import { pushAskKind } from '../utils/pushAsk'

const base = { seen: false, appStoreUrl: null, path: '/', tourActive: false }

it('asks wherever push can be turned on', () => {
  expect(pushAskKind('ask', base)).toBe('ask')
})

it('offers the app in an iPhone Safari tab only once the app is listed', () => {
  expect(pushAskKind('needs-install', base)).toBeNull()
  expect(pushAskKind('needs-install', { ...base, appStoreUrl: 'https://apps.apple.com/app/id1' })).toBe('get-app')
})

it('never asks again once seen, when push is on or blocked, or where it cannot work', () => {
  expect(pushAskKind('ask', { ...base, seen: true })).toBeNull()
  for (const s of ['on', 'blocked', 'unsupported'] as const) expect(pushAskKind(s, base)).toBeNull()
})

it('waits out setup, sign-in screens and a running tour', () => {
  for (const path of ['/welcome', '/login', '/register', '/reset-password']) expect(pushAskKind('ask', { ...base, path })).toBeNull()
  expect(pushAskKind('ask', { ...base, tourActive: true })).toBeNull()
  expect(pushAskKind('ask', { ...base, path: '/event/abc' })).toBe('ask')
})
