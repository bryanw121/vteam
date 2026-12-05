import { localDate } from './helpers/clock'

// Dec 4 2026: the page's own feed request is taken when the feed code loads, so the
// Events screen's first render already has the games (before, it drew empty, asked in
// an effect, drew again, and only then adopted a request that had finished long before).
const mockTake = jest.fn()
jest.mock('../lib/feedPrefetch', () => ({
  hasFeedPrefetch: () => true,
  takeFeedPrefetch: (...a: unknown[]) => mockTake(...a),
  feedPrefetchTiming: () => null,
}))
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn() } }))

describe('adoptFeedPrefetchAtLoad', () => {
  beforeEach(() => {
    jest.resetModules()
    mockTake.mockReset()
    ;(global as unknown as { window: unknown }).window = { innerWidth: 390 }
  })

  it("puts the first screen's months in the cache before any screen renders, from one adopted request", async () => {
    mockTake.mockReturnValue(Promise.resolve({ events: [], tournaments: [], external: [], previews: [] }))
    const { adoptFeedPrefetchAtLoad } = require('../hooks/feed/fetch')
    const { feedState, feedMonthKey } = require('../hooks/feed/state')
    const { getQueryData } = require('../lib/query')
    const { feedFirstMonths } = require('../utils/feedFirstMonths')
    const now = localDate(2026, 12, 4, 20)
    expect(adoptFeedPrefetchAtLoad(now)).toBe(true)
    const months = feedFirstMonths(now, false)
    expect(feedState.requestedMonths).toEqual(expect.arrayContaining(months))
    await new Promise(r => setTimeout(r, 0))
    expect(mockTake).toHaveBeenCalledTimes(1)
    for (const m of months) expect(getQueryData(feedMonthKey(m))).toEqual([])
  })
})
