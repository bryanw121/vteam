// vteam reads Skelly only through its API (/v1, with a partner key: Skelly #330, Dec 2026). Skelly
// stops publishing whole-city files to GitHub Pages, so an import still pointing there would
// quietly stop getting rows. The newest definition of each import function must not name GitHub
// Pages or raw GitHub files. (The app's court fallback, constants/schelagg.ts, moves when Skelly
// has a courts route.)
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'

const MIGRATIONS = join(__dirname, '..', 'supabase', 'migrations')
const PAGES = /github\.io|raw\.githubusercontent\.com/

const newestDefinition = (fn: string) => {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort()
  for (const f of files.reverse()) {
    const text = readFileSync(join(MIGRATIONS, f), 'utf8')
    const at = text.indexOf(`create or replace function public.${fn}(`)
    if (at >= 0) return { file: f, body: text.slice(at, text.indexOf('$$;', text.indexOf('$$', at) + 2)) }
  }
  throw new Error(`${fn} is not defined in any migration`)
}

describe('Skelly imports go through /v1', () => {
  it.each(['ingest_schelagg_feed', 'ingest_schelagg_programs', 'skelly_v1'])('%s does not read GitHub Pages', (fn) => {
    const { file, body } = newestDefinition(fn)
    expect({ file, pages: PAGES.test(body) }).toEqual({ file, pages: false })
  })
})
