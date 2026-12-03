/**
 * Cursor (keyset) pagination, the one way vteam pages a long list (Dec 2 2026).
 *
 * A page is read with `limit + 1` rows ordered by a sort key and then id, and the next page
 * starts after the last row shown: `key < last.key or (key = last.key and id < last.id)`.
 * Unlike OFFSET it stays fast at any depth and never skips or repeats a row when new rows
 * arrive while someone scrolls. The cursor handed to the app is opaque (base64url JSON), so
 * the sort key can change without callers caring.
 *
 * Pure: no React Native, no Supabase (server functions use the same rule in SQL).
 */
import type { Cursor, Page } from '../types'

const toB64 = (s: string): string =>
  typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s, 'utf8').toString('base64')
const fromB64 = (s: string): string =>
  typeof atob === 'function' ? decodeURIComponent(escape(atob(s))) : Buffer.from(s, 'base64').toString('utf8')

export function encodeCursor(c: Cursor): string {
  return toB64(JSON.stringify([c.k, c.id])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The cursor in `s`, or null for anything that isn't one (a stale or hand-edited link). */
export function decodeCursor(s: string | null | undefined): Cursor | null {
  if (!s || s.length > 512 || !/^[A-Za-z0-9_-]+$/.test(s)) return null
  try {
    const v = JSON.parse(fromB64(s.replace(/-/g, '+').replace(/_/g, '/')))
    if (!Array.isArray(v) || v.length !== 2) return null
    const [k, id] = v
    if ((typeof k !== 'string' && typeof k !== 'number') || typeof id !== 'string' || !id) return null
    return { k, id }
  } catch {
    return null
  }
}

/**
 * One page from `limit + 1` rows: the first `limit`, and a cursor after the last of them when
 * there was one more row (so the last page never asks again for nothing).
 */
export function pageOf<T>(rows: T[], limit: number, cursorOf: (row: T) => Cursor): Page<T> {
  const items = rows.slice(0, limit)
  const last = items[items.length - 1]
  return { items, next: rows.length > limit && last !== undefined ? encodeCursor(cursorOf(last)) : null }
}

/**
 * A PostgREST `or` filter for the rows after `cursor` in `column` order (then `id`):
 * descending `column.lt.k,and(column.eq.k,id.lt.id)`. Values are quoted, so timestamps with
 * `:` and `+` are safe.
 */
export function afterCursorFilter(column: string, cursor: Cursor, direction: 'asc' | 'desc'): string {
  const op = direction === 'desc' ? 'lt' : 'gt'
  const q = (v: string | number) => (typeof v === 'number' ? String(v) : `"${String(v).replace(/"/g, '\\"')}"`)
  return `${column}.${op}.${q(cursor.k)},and(${column}.eq.${q(cursor.k)},id.${op}.${q(cursor.id)})`
}

/** Pages joined in order, each row once (by id): a row that moved between pages isn't shown twice. */
export function joinPages<T>(pages: T[][], idOf: (row: T) => string): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const page of pages) for (const row of page) {
    const id = idOf(row)
    if (seen.has(id)) continue
    seen.add(id)
    out.push(row)
  }
  return out
}
