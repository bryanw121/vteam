/**
 * What Google may list and what it is told (constants/seo.ts, vercel.json, api/sitemap.ts).
 * Until Dec 22 2026 vteam had no description, robots.txt, sitemap or canonical address, and
 * nothing kept pages with players' names out of search results.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import outsidePage from '../api/outside-page'
import { injectHeadTags, previewHeadTags, resetIndexHtmlCache } from '../api/event-page'
import sitemap from '../api/sitemap'
import { servedPlace } from '../api/_lib/servedList'
import { SITEMAP_PATHS } from '../constants/seo'
import vercel from '../vercel.json'

jest.mock('fs/promises', () => ({ readFile: jest.fn() }))
const { readFile } = jest.requireMock('fs/promises') as { readFile: jest.Mock }

type Cond = { type: string; key?: string; value?: string }
type Route = { src?: string; dest?: string; headers?: Record<string, string>; continue?: boolean; has?: Cond[]; missing?: Cond[] }
const routes = vercel.routes as Route[]

/** The headers a plain request to the live site gets for `path`. */
function headersFor(path: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of routes) {
    const m = r.src && !r.has && new RegExp(`^${r.src}$`).exec(path)
    if (!m) continue
    for (const [k, v] of Object.entries(r.headers ?? {})) out[k] = v.replace(/\$(\d)/g, (_, n) => m[+n] ?? '')
    if (!r.continue) break
  }
  return out
}
const noindex = (path: string) => /noindex/.test(headersFor(path)['x-robots-tag'] ?? '')

/** Every address the app has, from app/: [id] becomes a sample. */
function appPaths(dir = join(__dirname, '..', 'app'), at = ''): string[] {
  return readdirSync(dir).flatMap(f => {
    const full = join(dir, f)
    if (statSync(full).isDirectory()) return appPaths(full, f.startsWith('(') ? at : `${at}/${f.replace(/\[.*\]/, 'x1')}`)
    if (f.startsWith('_') || f.startsWith('+') || !f.endsWith('.tsx')) return []
    const name = f.replace(/(\.web)?\.tsx$/, '').replace(/\[.*\]/, 'x1')
    return [name === 'index' ? at || '/' : `${at}/${name}`]
  })
}

/** The only pages Google may list. Adding one is a decision: it must not show players' names. */
const MAY_LIST = ['/', '/delete-account', '/leagues', '/place/x1/x1', '/privacy', '/terms', '/tournaments']

function call(handler: unknown, query: Record<string, string> = {}) {
  const res = {
    statusCode: 0, headers: {} as Record<string, string>, body: '',
    setHeader(k: string, v: string) { this.headers[k.toLowerCase()] = v },
    status(s: number) { this.statusCode = s; return this },
    send(b: string) { this.body = b },
    end() {},
  }
  const req = { method: 'GET', query, headers: { 'x-forwarded-host': 'vteam-x.vercel.app', 'x-forwarded-proto': 'https' } }
  return (handler as (q: typeof req, r: typeof res) => Promise<void>)(req, res).then(() => res)
}
const answer = (rows: unknown[], status = 200) => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(rows), { status })) as unknown as typeof fetch
}

const realFetch = global.fetch
beforeEach(() => {
  resetIndexHtmlCache()
  readFile.mockReset().mockResolvedValue('<html><head><meta charSet="utf-8"/><title>Home</title><meta name="description" content="Home words"/><meta property="og:title" content="Home"/><meta name="viewport" content="w"/></head><body>b</body></html>')
  process.env.SUPABASE_URL = 'https://proj.supabase.co'
  process.env.SUPABASE_ANON_KEY = 'anon-key'
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  global.fetch = realFetch
  delete process.env.SUPABASE_URL
  delete process.env.SUPABASE_ANON_KEY
  jest.restoreAllMocks()
})

describe('what Google may list', () => {
  it('is only the pages without players’ names; a new screen starts out unlisted', () => {
    expect([...new Set(appPaths())].filter(p => !noindex(p)).sort()).toEqual(MAY_LIST)
  })

  it('one address each: the home page and the fixed pages name theirs', () => {
    expect(headersFor('/').link).toBe('<https://www.vteamvolleyball.com/>; rel="canonical"')
    expect(headersFor('/privacy').link).toBe('<https://www.vteamvolleyball.com/privacy>; rel="canonical"')
    expect(headersFor('/chat').link).toBeUndefined()
    // A shared game's link (/?session=) has its own canonical, from api/outside-page.ts.
    const home = routes.find(r => r.src === '/' && r.headers?.link)!
    expect(home.missing!.map(m => m.key ?? m.value)).toEqual(expect.arrayContaining(['session', 'program', 'beta.vteamvolleyball.com']))
  })

  it('robots.txt points at the sitemap, which vercel.json serves', () => {
    expect(readFileSync(join(__dirname, '..', 'public', 'robots.txt'), 'utf8')).toContain('Sitemap: https://www.vteamvolleyball.com/sitemap.xml')
    expect(routes.find(r => r.dest === '/api/sitemap')!.src).toBe('/sitemap\\.xml')
    expect(existsSync(join(__dirname, '..', 'public', 'sitemap.xml'))).toBe(false) // the function's, not a stale file
  })
})

describe('GET /sitemap.xml', () => {
  it('lists the fixed pages and each place once', async () => {
    answer([{ id: 'a', region: 'austin', venue: 'The Crossover' }, { id: 'b', region: 'austin', venue: 'The Crossover' }, { id: 'c', region: 'nowhere', venue: 'X' }])
    const res = await call(sitemap)
    const locs = [...res.body.matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1])
    expect(locs).toEqual([...SITEMAP_PATHS.map(p => `https://www.vteamvolleyball.com${p}`), 'https://www.vteamvolleyball.com/place/austin/crossover'])
    for (const l of locs) expect(noindex(new URL(l).pathname)).toBe(false)
  })

  it('still lists the fixed pages when the places can’t be read, and asks again soon', async () => {
    answer([], 503)
    const res = await call(sitemap)
    expect(res.statusCode).toBe(200)
    expect(res.body.match(/<loc>/g)).toHaveLength(SITEMAP_PATHS.length)
    expect(res.headers['cache-control']).toContain('s-maxage=300')
  })
})

describe('a page’s own tags', () => {
  it('/tournaments and /leagues get their title, description and canonical', async () => {
    const res = await call(outsidePage, { list: 'leagues' })
    expect(res.body).toMatch(/<title>Volleyball leagues in /)
    expect(res.body).toContain('<link rel="canonical" href="https://www.vteamvolleyball.com/leagues"/>')
    expect(res.body).not.toContain('Home words')
  })

  it('a place is listed, an empty one is not, and a failed read never says it is gone', async () => {
    answer([{ venue: 'The Crossover', city: 'Cedar Park', title: 'Open play', starts_at: '2027-01-02T01:00:00Z', level: null, price: null }])
    const on = await call(outsidePage, { region: 'austin', place: 'crossover' })
    expect(on.body).toContain('<title>Volleyball at The Crossover, Cedar Park</title>')
    expect(on.body).toContain('<link rel="canonical" href="https://www.vteamvolleyball.com/place/austin/crossover"/>')
    answer([])
    expect((await call(outsidePage, { region: 'austin', place: 'crossover' })).body).toContain('<meta name="robots" content="noindex"/>')
    answer([], 503)
    expect((await call(outsidePage, { region: 'austin', place: 'crossover' })).body).not.toContain('noindex')
  })

  it('/tournaments, /leagues and a place carry their list as text, each its own (Dec 23 2026: Google listed none of the empty ones)', async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
    const program = { kind: 'tournament', region: 'austin', state: 'TX', org: 'ACES', city: 'Buda', weekdays: [], divisions: [], ends_on: null, registration_opens: null, registration_deadline: null, price_changes_on: null, team_price: '$100', individual_price: null, status: 'open' }
    answer([{ ...program, id: 'aces-1', title: 'Frosty <2s>', venue: 'CTX Beach', starts_on: day(9) }, { ...program, id: 'aces-2', title: 'Over', venue: 'X', starts_on: day(-9), ends_on: day(-8) }, { ...program, id: 'l-1', kind: 'league', title: 'Monday 6s', venue: 'Roots', starts_on: day(5), weekdays: ['Monday'] }])
    const t = await call(outsidePage, { list: 'tournaments' })
    expect(t.body).toContain('<h1>Volleyball tournaments</h1><h2>Austin</h2>')
    expect(t.body).toContain('<a href="/tournaments?program=aces-1">Frosty &lt;2s&gt;</a>')
    expect(t.body).toMatch(/ACES · .* · CTX Beach · Buda · \$100 team/)
    expect(t.body).not.toMatch(/>Over<|Monday 6s/)
    expect((await call(outsidePage, { list: 'leagues' })).body).toContain('Monday 6s')
    answer([{ venue: 'The Crossover', city: 'Cedar Park', title: 'Open play', starts_at: '2027-01-02T01:00:00Z', level: 'B', price: '$8' }])
    const place = await call(outsidePage, { region: 'austin', place: 'crossover' })
    expect(place.body).toContain('<h1>Volleyball at The Crossover, Cedar Park</h1><ul><li>Open play · Fri, Jan 1, 7:00 PM · B · $8</li></ul>')
    expect(place.body.indexOf('served-list')).toBeGreaterThan(place.body.indexOf('<body>'))
  })

  it('a list that can’t be read leaves the page as it was, and asks again soon', async () => {
    answer([], 503)
    const res = await call(outsidePage, { list: 'tournaments' })
    expect(res.statusCode).toBe(200)
    expect(res.body).not.toContain('served-list')
    expect(res.headers['cache-control']).toContain('s-maxage=30')
  })

  it('the list is capped, and the app takes it away when it draws its own', () => {
    const rows = Array.from({ length: 90 }, () => ({ venue: 'V', city: null, title: 'T', starts_at: '2027-01-02T01:00:00Z', level: null, price: null }))
    expect(servedPlace(rows, 'austin').match(/<li>/g)).toHaveLength(60)
    expect(readFileSync(join(__dirname, '..', 'lib', 'servedList.web.ts'), 'utf8')).toContain('SERVED_LIST_ID)?.remove()')
    expect(readFileSync(join(__dirname, '..', 'app', '_layout.tsx'), 'utf8')).toMatch(/if \(navReady\) removeServedList\(\)/)
  })

  it('replaces the home page’s tags instead of adding a second set', () => {
    const html = injectHeadTags('<head><title>Home</title><meta property="og:title" content="Home"/><meta name="twitter:card" content="x"/><meta name="viewport" content="w"/></head>',
      previewHeadTags({ state: 'upcoming', title: 'T', description: 'D', imageAlt: 'A' }, 'https://x/', 'https://x/i'))
    expect(html.match(/og:title/g)).toHaveLength(1)
    expect(html.match(/twitter:card/g)).toHaveLength(1)
    expect(html).toContain('viewport')
  })
})
