import { failedWriteMessage, isObjectionableError } from '../lib/toast'
import { BLOCKED_WORDS_MESSAGE, GENERIC_ERROR_MESSAGE } from '../constants/copy'

/**
 * App Review 1.2: the server refuses text with a word VTeam doesn't allow
 * (supabase/migrations/20261212060000_objectionable_text_filter.sql). The
 * player must be told why, not shown "Something went wrong" (which reads like
 * a bug and invites a retry that can't work).
 */
describe('refused text', () => {
  const refused = { code: 'PT422', message: 'objectionable_content', hint: 'This contains words VTeam does not allow.' }

  it('is recognised by its code or message', () => {
    expect(isObjectionableError(refused)).toBe(true)
    expect(isObjectionableError({ message: 'objectionable_content' })).toBe(true)
    expect(isObjectionableError({ code: '23505', message: 'duplicate key' })).toBe(false)
    expect(isObjectionableError(null)).toBe(false)
  })

  it('every failed-write toast says which words are the problem', () => {
    expect(failedWriteMessage(refused)).toBe(BLOCKED_WORDS_MESSAGE)
    expect(failedWriteMessage({ code: '42501', message: 'denied' })).toBe(GENERIC_ERROR_MESSAGE)
  })
})

describe('a direct message to someone who blocked you', () => {
  it('says the person is not taking messages', () => {
    const { failedWriteMessage, isBlockedByRecipientError } = require('../lib/toast')
    const { BLOCKED_BY_RECIPIENT_MESSAGE } = require('../constants/copy')
    const refused = { code: 'PT403', message: 'blocked_by_recipient' }
    expect(isBlockedByRecipientError(refused)).toBe(true)
    expect(failedWriteMessage(refused)).toBe(BLOCKED_BY_RECIPIENT_MESSAGE)
  })
})
