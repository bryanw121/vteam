import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'

const ROOT = join(__dirname, '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

function files(dir: string, match: RegExp): string[] {
  return readdirSync(join(ROOT, dir)).flatMap(name => {
    const p = `${dir}/${name}`
    if (statSync(join(ROOT, p)).isDirectory()) return files(p, match)
    return match.test(name) ? [p] : []
  })
}

/** Functions the migrations, read in order, end up refusing to signed-in clients. */
function refusedToClients(): Set<string> {
  const refused = new Set<string>()
  for (const f of files('supabase/migrations', /\.sql$/).filter(f => !f.endsWith('.down.sql')).sort()) {
    const sql = read(f).replace(/--[^\n]*/g, '')
    for (const m of sql.matchAll(/\b(grant|revoke)\s+(?:all|execute)(?:\s+privileges)?\s+on\s+function\s+([^;]*?)\s+(?:to|from)\s+([a-z_, ]+?)\s*;/gi)) {
      if (!/\bauthenticated\b/i.test(m[3])) continue
      for (const fn of m[2].matchAll(/(?:public\.)?(\w+)\s*\(/g)) {
        if (m[1].toLowerCase() === 'grant') refused.delete(fn[1])
        else refused.add(fn[1])
      }
    }
  }
  return refused
}

describe('client code and the functions it may call', () => {
  // Oct 28 2026: get_email_by_username became server-only, and e2e/sweep.mjs kept calling it.
  it('never calls a function the database refuses to clients', () => {
    const refused = refusedToClients()
    expect(refused).toContain('get_email_by_username')
    const bad: string[] = []
    for (const f of ['app', 'components', 'hooks', 'lib', 'utils', 'e2e', 'scripts'].flatMap(d => files(d, /\.(ts|tsx|mjs)$/))) {
      if (f === 'e2e/rls.spec.ts') continue // asserts these very refusals
      for (const m of read(f).matchAll(/(\w+!?)?\s*\.rpc\(\s*['"](\w+)['"]/g)) {
        if (m[1] === 'server!') continue // the integration suite's service-role client
        if (refused.has(m[2])) bad.push(`${f}: ${m[2]}`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('e2e games and the cleanup that runs beside them', () => {
  const shards = new Map([...read('.github/workflows/ci.yml').matchAll(/- shard: (\w+)\s*\n\s*specs: ([^\n]+)/g)].map(m => [m[1], m[2].trim().split(/\s+/)]))
  const eventsShard = shards.get('events') ?? []
  const insertsGames = (src: string) => /\.from\('events'\)\s*\.insert\(/.test(src)

  it('reads the shards', () => {
    expect(eventsShard).toContain('e2e/events.spec.ts')
    expect(shards.get('other')).toContain('e2e/scrollRestore.spec.ts')
  })

  // The events suite deletes every `[e2e <tag>]` game of the run, before and after its tests,
  // while the other shards are still running.
  it('a spec in another shard never gives its games the prefix the events suite deletes', () => {
    const others = [...shards].filter(([name]) => name !== 'events').flatMap(([, specs]) => specs)
    const bad = others.filter(f => f !== 'e2e/rls.spec.ts' && insertsGames(read(f)) && /E2E_TITLE_PREFIX/.test(read(f)))
    expect(bad).toEqual([])
  })

  it("the sweep knows every prefix the events shard's specs use", () => {
    const list = read('e2e/sweep.mjs').match(/EVENTS_SHARD_PREFIXES = \[([^\]]*)\]/)?.[1] ?? ''
    const swept = [...list.matchAll(/'([^']+)'/g)].map(m => m[1])
    expect(swept).toContain('e2e')
    const used = eventsShard.filter(f => insertsGames(read(f))).flatMap(f => [...read(f).matchAll(/`\[(e2e[\w-]*) \$\{E2E_RUN_TAG\}\]/g)].map(m => m[1]))
    expect(used.length).toBeGreaterThan(0)
    expect(used.filter(p => !swept.includes(p))).toEqual([])
  })
})
