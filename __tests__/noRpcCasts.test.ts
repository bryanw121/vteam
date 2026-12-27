import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

/**
 * `supabase.rpc('x' as never, args as never)` turns off type checking for that call: a renamed function or
 * argument compiles and fails for the player (Dec 21 2026: 18 calls, payments among them, though all were
 * in types/database.ts). Arguments the SQL takes null for: `{…} as RpcArgs<'fn'>`, which keeps the names checked.
 */
const ROOT = join(__dirname, '..')
/** Functions not in types/database.ts yet. Remove the cast and the entry once it is regenerated from live. */
const NOT_GENERATED_YET: string[] = ['set_running_late']

const files = (dir: string): string[] => readdirSync(join(ROOT, dir)).flatMap(name => {
  const p = `${dir}/${name}`
  return statSync(join(ROOT, p)).isDirectory() ? files(p) : /\.tsx?$/.test(name) ? [p] : []
})

it('no Supabase call casts its name or arguments to never', () => {
  const calls = ['app', 'components', 'contexts', 'hooks', 'lib', 'utils'].flatMap(files).flatMap(f =>
    [...readFileSync(join(ROOT, f), 'utf8').matchAll(/\.(?:rpc|from)\(\s*'(\w+)'((?:(?!\n\n)[\s\S]){0,900}?)(?:\n|$)(?=\s*(?:if|return|const|\}|\.))/g)]
      .filter(m => /\bas never\b/.test(m[2])).map(m => ({ f, fn: m[1] })))
  expect(calls.filter(c => !NOT_GENERATED_YET.includes(c.fn)).map(c => `${c.f}: ${c.fn}`)).toEqual([])
})

it('the exceptions are still missing from the generated types', () => {
  const types = readFileSync(join(ROOT, 'types/database.ts'), 'utf8')
  expect(NOT_GENERATED_YET.filter(fn => new RegExp(`^      ${fn}: \\{`, 'm').test(types))).toEqual([])
})
