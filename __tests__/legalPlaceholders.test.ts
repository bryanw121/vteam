import { DELETE_ACCOUNT_MARKDOWN, PRIVACY_MARKDOWN, TERMS_MARKDOWN } from '../constants/legal'

// App Review (Dec 4 2026) and Google Play open /terms, /privacy and /delete-account.
// A `\\[...\\]` placeholder there renders highlighted and reads as an unfinished policy,
// so the published documents may not carry any.
describe('published legal documents', () => {
  it.each([
    ['Terms', TERMS_MARKDOWN],
    ['Privacy Policy', PRIVACY_MARKDOWN],
    ['Delete account', DELETE_ACCOUNT_MARKDOWN],
  ])('%s has no unfilled placeholders', (_name, text) => {
    expect(text.match(/\\\[[^\]]*\\\]/g) ?? []).toEqual([])
  })
})
