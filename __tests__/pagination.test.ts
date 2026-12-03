/**
 * Cursor pagination (Dec 2 2026): long lists are read a page at a time with a cursor
 * (`utils/cursor.ts`, `hooks/usePagedQuery.ts`), never with a fixed cap that silently hides
 * everything past it, and never with OFFSET (slow at depth; skips or repeats rows when new ones
 * arrive mid-scroll).
 */
import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { afterCursorFilter, decodeCursor, encodeCursor, joinPages, pageOf } from '../utils/cursor'
import type { Cursor } from '../types'

const ROOT = resolve(__dirname, '..')

describe('cursor helpers', () => {
  it('round-trips a cursor and refuses anything else', () => {
    const c: Cursor = { k: '2026-11-01T18:00:00+00:00', id: 'e9' }
    expect(decodeCursor(encodeCursor(c))).toEqual(c)
    expect(decodeCursor(encodeCursor({ k: 42, id: 'x' }))).toEqual({ k: 42, id: 'x' })
    for (const bad of [null, '', 'not base64!', encodeCursor({ k: 'a', id: '' }), 'W10', 'x'.repeat(600)]) {
      expect(decodeCursor(bad as string | null)).toBeNull()
    }
  })

  it('gives a next cursor only when there was one more row', () => {
    const rows = [1, 2, 3].map(n => ({ id: `r${n}`, at: n }))
    const full = pageOf(rows, 2, r => ({ k: r.at, id: r.id }))
    expect(full.items.map(r => r.id)).toEqual(['r1', 'r2'])
    expect(decodeCursor(full.next)).toEqual({ k: 2, id: 'r2' })
    expect(pageOf(rows.slice(0, 2), 2, r => ({ k: r.at, id: r.id })).next).toBeNull()
  })

  it('builds the keyset filter both ways, quoting text', () => {
    expect(afterCursorFilter('created_at', { k: '2026-01-01T00:00:00+00:00', id: 'a' }, 'desc'))
      .toBe('created_at.lt."2026-01-01T00:00:00+00:00",and(created_at.eq."2026-01-01T00:00:00+00:00",id.lt."a")')
    expect(afterCursorFilter('n', { k: 5, id: 'b' }, 'asc')).toBe('n.gt.5,and(n.eq.5,id.gt."b")')
  })

  it('joins pages with each row once', () => {
    expect(joinPages([[{ id: 'a' }, { id: 'b' }], [{ id: 'b' }, { id: 'c' }]], r => r.id).map(r => r.id)).toEqual(['a', 'b', 'c'])
  })

  it('never skips or repeats a row while new rows arrive between pages (keyset, newest first)', () => {
    // An in-memory table read the way the server does: key desc, then id desc, after the cursor.
    type Row = { id: string; at: number }
    let table: Row[] = Array.from({ length: 23 }, (_, i) => ({ id: `r${String(i).padStart(2, '0')}`, at: 1000 - Math.floor(i / 2) }))
    const read = (cursor: string | null, limit: number) => {
      const after = decodeCursor(cursor)
      const sorted = [...table].sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))
      const rest = after ? sorted.filter(r => r.at < (after.k as number) || (r.at === after.k && r.id < after.id)) : sorted
      return pageOf(rest.slice(0, limit + 1), limit, r => ({ k: r.at, id: r.id }))
    }
    const original = new Set(table.map(r => r.id))
    const seen: string[] = []
    let next: string | null = null
    let page = 0
    do {
      const p = read(next, 5)
      seen.push(...p.items.map(r => r.id))
      next = p.next
      // Someone posts while the list is being scrolled.
      table = [...table, { id: `new${page}`, at: 2000 + page }]
      page++
    } while (next)
    expect(new Set(seen).size).toBe(seen.length)
    expect(seen.filter(id => original.has(id)).length).toBe(original.size)
  })
})

/** Where a query reads a fixed number of rows that could be more than one screen. */
function listReads(): { file: string; line: string }[] {
  const out: { file: string; line: string }[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) { walk(p); continue }
      if (!/\.(ts|tsx)$/.test(name)) continue
      const src = readFileSync(p, 'utf8')
      if (/pageOf\(|usePagedQuery\(/.test(src)) continue // paged
      for (const line of src.split('\n')) {
        const m = line.match(/\.limit\(\s*([^)]+)\)|\.range\(|p_offset/)
        if (!m) continue
        const n = m[1] !== undefined ? Number(m[1]) : NaN
        if (Number.isFinite(n) && n <= 25) continue // a small fixed read (one row, a short list)
        out.push({ file: relative(ROOT, p), line: line.trim() })
      }
    }
  }
  for (const d of ['app', 'components', 'hooks', 'lib', 'utils']) walk(join(ROOT, d))
  return out
}

/**
 * Lists read with a fixed cap or OFFSET before cursor pages, each with why it is still so.
 * This list only shrinks: move a read to `usePagedQuery` and take its line out.
 */
const NOT_YET_PAGED: Record<string, string> = {
  'hooks/usePaymentStores.ts': 'unmatched payments: 50 newest; moves with Explore (Transactions)',
  'hooks/useTournamentList.ts': 'club tournament list: snapshotted for first paint (#288); Past moves to pages',
  'hooks/tournament/api.ts': 'comments: already a page + 1 with Show older',
  'hooks/useExternalPrograms.ts': 'a mirror of Skelly\'s feed, grouped client-side; the feed itself is small',
  'hooks/useRefunds.ts': 'open refund requests: 50; moves with Explore (Transactions)',
  'hooks/event/useEventData.ts': 'comments: already a page + 1 with Show older',
  'hooks/useNotifications.ts': 'inbox: 80 newest, grouped client-side; next to move',
  'hooks/useMessages.ts': 'chat: keyset on created_at already (before cursor); moves to the shared hook',
  'hooks/useAdminMetrics.ts': 'admin People: limit × pages from offset 0; replaced by Explore',
  'hooks/useFreeAgents.ts': 'find a team: 200 per program; next to move',
  'utils/alsoOnQuery.ts': 'Also on: a handful of later dates for one sheet',
}

it('guard: a long list is cursor-paged, or listed above with a reason', () => {
  const offenders = listReads().filter(r => !NOT_YET_PAGED[r.file])
  expect(offenders).toEqual([])
})

it('guard: the not-yet-paged list has no stale entries', () => {
  const files = new Set(listReads().map(r => r.file))
  expect(Object.keys(NOT_YET_PAGED).filter(f => !files.has(f))).toEqual([])
})

it('guard: new SQL functions page with a cursor, never an offset', () => {
  // Functions from before cursor pages (admin_users) are grandfathered by date.
  const dir = join(ROOT, 'supabase/migrations')
  const offenders = readdirSync(dir)
    .filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql') && f >= '20261202280000')
    .filter(f => /\boffset\s+(p_|\$|\d)/i.test(readFileSync(join(dir, f), 'utf8')) || /\bp_offset\b/i.test(readFileSync(join(dir, f), 'utf8')))
  expect(offenders).toEqual([])
})
