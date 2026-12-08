import { pushSetupReason, shouldNotePushSetup, __resetPushSetupNotes } from '../utils/pushSetupReason'

describe('pushSetupReason', () => {
  it('keeps the code and the start of the message', () => {
    expect(pushSetupReason({ code: 'E_REGISTRATION_FAILED', message: "No valid 'aps-environment' entitlement string found" }))
      .toBe("E_REGISTRATION_FAILED: No valid 'aps-environment' entitlement string found")
  })
  it('never records a push token or a long id', () => {
    const r = pushSetupReason(new Error('bad ExponentPushToken[abc123] for 0123456789abcdef0123'))
    expect(r).not.toMatch(/abc123|0123456789abcdef/)
  })
  it('handles a bare string or nothing', () => {
    expect(pushSetupReason('denied')).toBe('error: denied')
    expect(pushSetupReason(undefined)).toBe('error')
  })
})

describe('shouldNotePushSetup', () => {
  beforeEach(() => __resetPushSetupNotes())
  it('records each step and outcome once per run', () => {
    expect(shouldNotePushSetup('register', 'failed', 'x')).toBe(true)
    expect(shouldNotePushSetup('register', 'failed', 'x')).toBe(false)
    expect(shouldNotePushSetup('register', 'ok', '')).toBe(true)
  })
})
