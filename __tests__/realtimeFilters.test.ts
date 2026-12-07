import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'

// Dec 6 2026 (capacity review): every signed-in app subscribed to Postgres changes on ALL of
// `messages`, unfiltered. Realtime RLS-checks each change once per subscriber, on one thread, so
// every chat message cost one check per player online and chat would lag at a few hundred
// online. Chat now uses private Broadcast topics (migration 20261206040000_chat_broadcast.sql).
// Guard the pattern: every realtime binding is either filtered (`filter:`) to a few rows or a
// private broadcast (`broadcast: true`). Never an app-wide unfiltered table subscription.
const ROOT = resolve(__dirname, '..')
const DIRS = ['app', 'components', 'hooks', 'lib', 'utils', 'contexts']

function files(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...files(p))
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(p)
  }
  return out
}

/** The `{ … }` object literal around position `i` (one level: bindings are flat objects). */
function enclosingObject(src: string, i: number): string {
  const start = src.lastIndexOf('{', i)
  const end = src.indexOf('}', i)
  return start === -1 || end === -1 ? '' : src.slice(start, end + 1)
}

const sources = DIRS.flatMap(d => files(join(ROOT, d))).map(f => ({ f: relative(ROOT, f), src: readFileSync(f, 'utf8') }))

/** Realtime bindings: an object with `table:` and `handler` in a file that builds RealtimeBinding values or subscribes. */
const bindings = sources
  .filter(({ src }) => /RealtimeBinding|useRealtimeChannel\(/.test(src))
  .flatMap(({ f, src }) =>
    Array.from(src.matchAll(/\btable:\s*['"`]/g))
      .map(m => enclosingObject(src, m.index ?? 0))
      .filter(obj => /\bhandler\b/.test(obj))
      .map(obj => ({ f, obj })),
  )

it('finds the realtime bindings', () => {
  expect(bindings.length).toBeGreaterThanOrEqual(5)
  expect(bindings.some(b => /broadcast:\s*true/.test(b.obj))).toBe(true)
})

it('every realtime binding is filtered or a private broadcast', () => {
  const bad = bindings
    .filter(({ obj }) => !/\bfilter\b/.test(obj) && !/broadcast:\s*true/.test(obj))
    .map(({ f, obj }) => `${f}: ${obj.replace(/\s+/g, ' ').slice(0, 120)}`)
  expect(bad).toEqual([])
})

it('nobody opens a Realtime channel outside lib/realtime', () => {
  const direct = sources.filter(({ f, src }) => f !== join('lib', 'realtime.ts') && /supabase\s*\.\s*channel\s*\(/.test(src)).map(s => s.f)
  expect(direct).toEqual([])
})
