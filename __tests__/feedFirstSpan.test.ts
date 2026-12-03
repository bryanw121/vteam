/**
 * #184: the Events feed request started from the page's <head>. The inline
 * script's span must equal the app's for the same clock, and the hook adopts
 * it only for the same span and viewer.
 */
import { feedSpanArgs } from '../utils/feedFirstSpan'
import { buildFeedPrefetchScript } from '../utils/feedPrefetchScript'
import { feedPrefetchTiming, takeFeedPrefetch } from '../lib/feedPrefetch.web'
import { TIMEOUT_MESSAGE } from '../lib/serverHealth'
import { HARD_TIMEOUT_MS } from '../utils/serverHealth'
import { monthEndIso, monthStartIso } from '../utils/monthKeys'
import { feedFirstMonths } from '../utils/feedFirstMonths'
import { readFileSync } from 'fs'
import { join } from 'path'
import { localDateKey } from '../utils'
import { EXTERNAL_SESSION_MAX_AGE_MS } from '../constants/events'
/** A Date at this wall-clock time in the zone the tests run in (month is 1-based). */
const localDate = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi)

/** What the Events screen asks for first: the screen's own function (#Dec 3 2026: this used to be a copy of the rule in this file, so the desktop mismatch in weeks that began last month went unseen). */
function appSpan(now: Date, wide: boolean) {
  const months = feedFirstMonths(now, wide)
  return { p_start: monthStartIso(months[0]), p_end: monthEndIso(months[months.length - 1]) }
}

const DATES = [
  localDate(2026, 11, 7, 13, 20), // mid-month
  localDate(2026, 11, 30, 23, 50), // week runs into December
  localDate(2026, 12, 1, 0, 5), // week started in November
  localDate(2026, 12, 3, 10, 0), // week started in November (desktop asked twice before Dec 2026)
  localDate(2026, 12, 31, 22, 0), // year end
  localDate(2026, 3, 8, 3, 0), // spring-forward day
]

/** Every day of 2026 and 2027, early and late. */
const EVERY_DAY = (() => {
  const out: Date[] = []
  for (let d = localDate(2026, 1, 1); d.getFullYear() < 2028; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    out.push(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 30), new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 30))
  }
  return out
})()

describe('feedSpanArgs', () => {
  it.each(DATES.map(d => [d.toISOString(), d] as const))('matches the app span at %s, narrow and wide', (_, d) => {
    for (const wide of [false, true]) {
      const args = feedSpanArgs(d.getTime(), wide, EXTERNAL_SESSION_MAX_AGE_MS)
      expect({ p_start: args.p_start, p_end: args.p_end }).toEqual(appSpan(d, wide))
      expect(args.p_external_updated_since).toBe(new Date(d.getTime() - EXTERNAL_SESSION_MAX_AGE_MS).toISOString())
    }
  })

  it('matches what the Events screen asks for on every day of two years, narrow and wide', () => {
    const misses: string[] = []
    for (const d of EVERY_DAY) {
      for (const wide of [false, true]) {
        const args = feedSpanArgs(d.getTime(), wide, EXTERNAL_SESSION_MAX_AGE_MS)
        const app = appSpan(d, wide)
        if (args.p_start !== app.p_start || args.p_end !== app.p_end) misses.push(`${localDateKey(d)} ${wide ? 'wide' : 'narrow'}`)
      }
    }
    expect(misses).toEqual([])
  })

  it('the Events screen loads its desktop span through feedFirstMonths', () => {
    // The span above is only the screen's if the screen uses this function for it.
    const src = readFileSync(join(__dirname, '..', 'app', '(app)', '(tabs)', '(main)', 'index.tsx'), 'utf8')
    expect(src).toMatch(/feedFirstMonths\(new Date\(`\$\{today\}T12:00:00`\), true\)/)
  })

  it('works the same from its own source (the way the inline script runs it)', () => {
    const fromSource = new Function(`return (${feedSpanArgs.toString()})`)() as typeof feedSpanArgs
    for (const d of DATES) {
      for (const wide of [false, true]) {
        expect(fromSource(d.getTime(), wide, 1000)).toEqual(feedSpanArgs(d.getTime(), wide, 1000))
      }
    }
  })
})

describe('buildFeedPrefetchScript', () => {
  const ORIGIN = 'https://abcref.supabase.co'
  const script = buildFeedPrefetchScript(ORIGIN, 'anon-key')

  function run(opts: { path?: string; session?: object | null; width?: number }) {
    const calls: { url: string; init: { headers: Record<string, string>; body: string } }[] = []
    const win: Record<string, unknown> = {}
    win.fetch = (url: string, init: { headers: Record<string, string>; body: string }) => {
      calls.push({ url, init })
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ events: [] }) })
    }
    const store: Record<string, string> = {}
    if (opts.session) store['sb-abcref-auth-token'] = JSON.stringify(opts.session)
    const localStorage = { getItem: (k: string) => store[k] ?? null }
    new Function('window', 'location', 'localStorage', 'fetch', 'innerWidth', script)(
      win, { pathname: opts.path ?? '/' }, localStorage, win.fetch, opts.width ?? 390,
    )
    return { calls, win }
  }

  it('stays small', () => {
    // Inlined in every page's <head>; 1,600 before #331 added the response time.
    expect(script.length).toBeLessThan(1700)
  })

  it('records when the response arrived, apart from when it started (#331)', async () => {
    const { win } = run({})
    const feed = (win.__vteamPrefetch as { feed: { at: number; doneAt?: number; promise: Promise<unknown> } }).feed
    expect(typeof feed.at).toBe('number')
    await feed.promise
    expect(feed.doneAt).toBeGreaterThanOrEqual(feed.at)
  })

  it('on / posts the first span with the anon key for a guest', () => {
    const { calls, win } = run({})
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(`${ORIGIN}/rest/v1/rpc/get_feed_span`)
    expect(calls[0].init.headers.Authorization).toBe('Bearer anon-key')
    const body = JSON.parse(calls[0].init.body)
    const span = feedSpanArgs(Date.now(), false, EXTERNAL_SESSION_MAX_AGE_MS)
    expect(body.p_start).toBe(span.p_start)
    expect(body.p_end).toBe(span.p_end)
    expect((win.__vteamPrefetch as { feed: { viewer: null } }).feed.viewer).toBeNull()
  })

  it('uses the stored token only while it is valid for another minute', () => {
    const fresh = { access_token: 'tok', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1' } }
    const ok = run({ session: fresh })
    expect(ok.calls[0].init.headers.Authorization).toBe('Bearer tok')
    expect((ok.win.__vteamPrefetch as { feed: { viewer: string } }).feed.viewer).toBe('u1')

    const expiring = run({ session: { ...fresh, expires_at: Math.floor(Date.now() / 1000) + 30 } })
    expect(expiring.calls[0].init.headers.Authorization).toBe('Bearer anon-key')
    expect((expiring.win.__vteamPrefetch as { feed: { viewer: null } }).feed.viewer).toBeNull()
  })

  it('asks for four months on a wide screen, and nothing off the Events path', () => {
    const wide = run({ width: 1280 })
    const span = feedSpanArgs(Date.now(), true, EXTERNAL_SESSION_MAX_AGE_MS)
    expect(JSON.parse(wide.calls[0].init.body).p_end).toBe(span.p_end)
    expect(run({ path: '/event/abc' }).calls).toHaveLength(0)
  })
})

describe('feedPrefetchTiming (#331)', () => {
  it('splits server time from the app picking it up', async () => {
    const at = Date.now() - 3_000
    ;(window as unknown as { __vteamPrefetch: object }).__vteamPrefetch = {
      feed: { start: 's', end: 'e', viewer: null, at, doneAt: at + 400, promise: Promise.resolve({ events: [] }) },
    }
    await takeFeedPrefetch('s', 'e', null)
    const t = feedPrefetchTiming()
    expect(t?.serverMs).toBe(400)
    expect(t?.bootMs).toBeGreaterThanOrEqual(3_000)
    expect(t?.at).toBe(at)
  })
})

describe('takeFeedPrefetch', () => {
  const put = (feed: object) => { (window as unknown as { __vteamPrefetch: object }).__vteamPrefetch = { feed } }
  const promise = Promise.resolve({ events: [] })

  it('hands over a matching prefetch once', async () => {
    put({ start: 's', end: 'e', viewer: 'u1', at: Date.now(), promise })
    const taken = takeFeedPrefetch('s', 'e', 'u1')
    await expect(taken).resolves.toEqual({ events: [] })
    expect(takeFeedPrefetch('s', 'e', 'u1')).toBeNull()
  })

  it("gives up on it at the app's hard limit after it started, like its own reads (#289)", async () => {
    jest.useFakeTimers()
    try {
      put({ start: 's', end: 'e', viewer: null, at: Date.now() - 10_000, promise: new Promise(() => {}) })
      const taken = takeFeedPrefetch('s', 'e', null)
      let settled = false
      taken?.then(() => { settled = true }, () => { settled = true })
      jest.advanceTimersByTime(5_000) // 15 s: slow, not given up
      await Promise.resolve()
      expect(settled).toBe(false)
      const assertion = expect(taken).rejects.toThrow(TIMEOUT_MESSAGE)
      jest.advanceTimersByTime(HARD_TIMEOUT_MS)
      await assertion
    } finally {
      jest.useRealTimers()
    }
  })

  it('drops it for another span, another viewer, or when older than 15 s', () => {
    put({ start: 's', end: 'e', viewer: null, at: Date.now(), promise })
    expect(takeFeedPrefetch('s', 'e2', null)).toBeNull()
    put({ start: 's', end: 'e', viewer: null, at: Date.now(), promise })
    expect(takeFeedPrefetch('s', 'e', 'u1')).toBeNull()
    put({ start: 's', end: 'e', viewer: null, at: Date.now() - 16_000, promise })
    expect(takeFeedPrefetch('s', 'e', null)).toBeNull()
  })
})
