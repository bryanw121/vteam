import {
  generateReclubClaimCode,
  mapReclubToProfile,
  normalizeReclubHandle,
  parseReclubProfileJson,
  verifyClaimCodeInBio,
} from '../utils/reclubImport'

describe('Reclub profile import (#16)', () => {
  it('normalizes handles and Reclub profile URLs', () => {
    expect(normalizeReclubHandle('@alex_vb')).toBe('alex_vb')
    expect(normalizeReclubHandle('alex.vb')).toBe('alex.vb')
    expect(normalizeReclubHandle('https://reclub.co/@alex_vb')).toBe('alex_vb')
    expect(normalizeReclubHandle('https://www.reclub.co/users/alex-vb?ref=share')).toBe('alex-vb')
    expect(normalizeReclubHandle('bad handle!')).toBeNull()
    expect(normalizeReclubHandle('')).toBeNull()
  })

  it('generates a claim code and verifies it case-insensitively in the bio', () => {
    const code = generateReclubClaimCode('user-123')
    expect(code).toMatch(/^vteam-claim-[0-9a-f]{6}$/)
    expect(verifyClaimCodeInBio(`Austin setter ${code.toUpperCase()}`, code)).toBe(true)
    expect(verifyClaimCodeInBio('Austin setter', code)).toBe(false)
  })

  it('maps name, https avatar, bio (stripping claim code), and deduped clubs without importing reputation', () => {
    const code = generateReclubClaimCode('user-123')
    const parsed = parseReclubProfileJson(JSON.stringify({
      handle: '@alex_vb',
      displayName: 'Alex Rivera',
      bio: `Love sand 2s! ${code}`,
      avatarUrl: 'https://cdn.reclub.co/p/alex.jpg',
      clubs: ['Austin Sand', 'Austin Sand', 'Eastside VB'],
      points: 9999,
      kudos: 500,
    }))
    expect(parsed).not.toBeNull()
    const mapped = mapReclubToProfile(parsed!, code)
    expect(mapped).toEqual({
      source: 'reclub',
      handle: 'alex_vb',
      first_name: 'Alex',
      last_name: 'Rivera',
      bio: 'Love sand 2s!',
      avatar_url: 'https://cdn.reclub.co/p/alex.jpg',
      clubs: ['Austin Sand', 'Eastside VB'],
    })
    expect('points' in mapped).toBe(false)
    expect('kudos' in mapped).toBe(false)
  })

  it('rejects non-https avatar URLs', () => {
    const mapped = mapReclubToProfile({
      handle: 'alex_vb',
      avatarUrl: 'javascript:alert(1)',
    })
    expect(mapped.avatar_url).toBeNull()
  })
})
