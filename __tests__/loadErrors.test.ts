/**
 * A page that couldn't load says so, in the app's words, with Retry (Dec 21 2026: a game page showed
 * the server's own text, and Blocked people and Hidden in feed said "none" when the read had failed).
 * In a browser: scripts/shots/page-shell-flow.mjs.
 */
import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'

const ROOT = join(__dirname, '..')
const files = (dir: string): string[] => readdirSync(dir).flatMap(n => {
  const p = join(dir, n)
  return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(n) ? [p] : []
})

/** Each `<ScreenState …>` opening tag's prop, with a plain name followed to where the file sets it. */
function props(src: string, prop: string): string[] {
  return src.split('<ScreenState').slice(1).flatMap(rest => {
    const at = rest.search(new RegExp(`\\s${prop}=\\{`))
    const end = rest.search(/^\s*>|[^=]>\s*$/m)
    if (at < 0 || (end >= 0 && at > end)) return []
    let depth = 0, i = rest.indexOf('{', at)
    const start = i + 1
    do { if (rest[i] === '{') depth++; if (rest[i] === '}') depth--; i++ } while (depth && i < rest.length)
    const value = rest.slice(start, i - 1).trim()
    const set = /^\w+$/.test(value) ? src.match(new RegExp(`const ${value} = ([^\\n]+)`))?.[1] : null
    return [set ?? value]
  })
}
/** Ready as soon as loading ends, failed or not: ScreenState then never shows the error. */
const READY_WHEN_FAILED = /^!\s*[\w.]*(l|L)oading(\s*\|\||$)/
const screens = ['app', 'components'].flatMap(d => files(join(ROOT, d))).map(p => ({ file: p.slice(ROOT.length + 1), src: readFileSync(p, 'utf8') })).filter(f => f.src.includes('<ScreenState'))

it("no screen shows the server's own error text", () => {
  expect(screens.filter(f => props(f.src, 'error').some(v => /\.message\b/.test(v))).map(f => f.file)).toEqual([])
  expect(props('const loadError = data.loadError?.message ?? null\n<ScreenState error={loadError}>', 'error')[0]).toMatch(/\.message/)
})

it('no screen counts a failed read as ready', () => {
  /** Only shrinks. */
  const NOT_YET = ['components/host/PayProductSheet.tsx']
  const bad = screens.filter(f => props(f.src, 'error').length > 0 && props(f.src, 'ready').some(v => READY_WHEN_FAILED.test(v))).map(f => f.file)
  expect(bad).toEqual(NOT_YET)
  expect('!isLoading || entries.length > 0').toMatch(READY_WHEN_FAILED)
})
