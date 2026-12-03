/**
 * In PL/pgSQL, `if <condition> then` reads the condition up to the first THEN, so a CASE
 * expression inside it (`if x < now() - case k when 'a' then … end then`) cuts the condition short
 * and the whole CREATE FUNCTION fails with "syntax error at end of input" (Dec 2 2026, #466, caught
 * on beta). Put the CASE in the loop's query or a variable instead.
 */
import { readdirSync, readFileSync } from 'fs'
import { join, resolve } from 'path'

const DIR = resolve(__dirname, '../supabase/migrations')

/** IF / ELSIF lines (up to their THEN) that contain a CASE. */
export function ifWithCase(sql: string): string[] {
  const out: string[] = []
  // Each IF on its own: a match must not swallow the next one (an "if" in a comment would).
  for (const m of sql.matchAll(/\b(?:if|elsif)\b/gi)) {
    const rest = sql.slice(m.index! + m[0].length)
    const then = rest.search(/\bthen\b/i)
    if (then < 0) continue
    const cond = rest.slice(0, then)
    if (/\bcase\b/i.test(cond) && !/[;]/.test(cond)) out.push((m[0] + cond).replace(/\s+/g, ' ').slice(0, 120))
  }
  return out
}

it('finds a CASE inside an IF condition', () => {
  expect(ifWithCase("if a < now() - case k when 'x' then 1 else 2 end then")).toHaveLength(1)
  expect(ifWithCase('if a < now() - r.max_age then')).toHaveLength(0)
  expect(ifWithCase("select case when a then 1 end; if b then")).toHaveLength(0)
})

it('guard: no migration since Dec 2 2026 puts a CASE inside a PL/pgSQL IF', () => {
  const offenders = readdirSync(DIR)
    .filter(f => f.endsWith('.sql') && f >= '20261202290000')
    .flatMap(f => ifWithCase(readFileSync(join(DIR, f), 'utf8')).map(line => `${f}: ${line}`))
  expect(offenders).toEqual([])
})
