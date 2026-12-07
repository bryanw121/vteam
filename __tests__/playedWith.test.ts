import { PLAYED_WITH_RECAP_MS, playedWithCaption, showPlayedWith, visiblePlayedWith } from '../utils/playedWith'

describe('played with (#442)', () => {
  it('says how many games and the last day, in the city', () => {
    // 1:00 AM UTC on Nov 15 is still Saturday evening Nov 14 in Austin.
    expect(playedWithCaption({ games_together: 3, last_played_at: '2026-11-15T01:00:00' })).toBe('3 games · Sat, Nov 14')
    expect(playedWithCaption({ games_together: 1, last_played_at: '2026-11-15T01:00:00Z' })).toBe('Sat, Nov 14')
  })

  it('the recap offers it for a week after the game', () => {
    expect(showPlayedWith(1000, 1000 + 60_000)).toBe(true)
    expect(showPlayedWith(1000, 1000 + PLAYED_WITH_RECAP_MS + 1)).toBe(false)
  })

  it('shows the first few until See all', () => {
    expect(visiblePlayedWith([1, 2, 3, 4, 5], 3, false)).toEqual([1, 2, 3])
    expect(visiblePlayedWith([1, 2, 3, 4, 5], 3, true)).toEqual([1, 2, 3, 4, 5])
  })
})
