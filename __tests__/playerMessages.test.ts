import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative } from 'path'
import ts from 'typescript'
import { playersWords } from '../hooks/event/rules'

// Dec 21 2026: a host removing someone already gone was told to "ensure the Supabase delete policy for
// event_guests is installed". Words for whoever builds the app never reach a player: not in any text the
// app holds, and not in a server message passed on to them.
const ROOT = join(__dirname, '..')
const BUILDER_WORDS = /\bsupabase\b|\bsql\b|\brpc\b|\brls\b|\brow[- ]level security\b|\b(delete|update|insert|select) policy\b|\bpolic(y|ies) for \w+_\w+/i
/** The Privacy Policy must name who handles players' data; the prefetch is a script, not words. */
const REVIEWED = ['constants/legal.ts', 'utils/feedPrefetchScript.ts']
/** Text that is never shown: console and error-report labels, query strings and settings names. */
const NOT_SHOWN = new Set(['warn', 'error', 'log', 'info', 'captureMessage', 'addBreadcrumb', 'reportEventError', 'reportHostError', 'from', 'rpc', 'select', 'startsWith', 'includes'])

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return sources(p)
    return /\.tsx?$/.test(name) ? [p] : []
  })
}

/** Sentences in the code (not comments) that use a builder's word. */
export function builderText(src: string, file = 'x.tsx'): string[] {
  const out: string[] = []
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return
    if (ts.isCallExpression(n)) {
      const callee = ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : n.expression.getText(sf)
      const onToast = ts.isPropertyAccessExpression(n.expression) && n.expression.expression.getText(sf) === 'toast'
      if (!onToast && NOT_SHOWN.has(callee)) return
    }
    const text = ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n) || ts.isJsxText(n) ? n.text : null
    // A sentence has a space; a key, a path or a module name doesn't.
    if (text && /\s/.test(text.trim()) && BUILDER_WORDS.test(text)) out.push(text.trim())
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return out
}

it('finds a message written for whoever builds the app', () => {
  expect(builderText("toast.show({ message: 'Ask for the Supabase policy to be installed' })")).toHaveLength(1)
  expect(builderText("throw new Error('Update blocked — add an RLS UPDATE policy')")).toHaveLength(1)
  expect(builderText('const a = <Text>Run this SQL first</Text>')).toHaveLength(1)
  expect(builderText("console.warn('supabase said no'); /* the Supabase policy */ const t = 'Read our Privacy Policy'")).toEqual([])
})

it('no text in the app talks to a player about Supabase, SQL, policies or RPCs', () => {
  const found = ['app', 'components', 'contexts', 'hooks', 'lib', 'utils', 'constants']
    .flatMap(d => sources(join(ROOT, d)))
    .filter(f => !REVIEWED.includes(relative(ROOT, f)))
    .flatMap(f => builderText(readFileSync(f, 'utf8'), f).map(t => `${relative(ROOT, f)}: ${t}`))
  expect(found).toEqual([])
})

it('a server message is passed on only when a player can read it', () => {
  expect(playersWords('Only players who are going can be marked')).toBe('Only players who are going can be marked')
  for (const m of [
    'new row violates row-level security policy for table "event_attendees"',
    'Could not find the function public.set_no_show in the schema cache',
    'permission denied for table events', undefined, '',
  ]) expect(playersWords(m)).toBeNull()
})

it('hooks never show a raw server message', () => {
  const raw = sources(join(ROOT, 'hooks')).filter(f => /message:\s*(e|err|error)\.message/.test(readFileSync(f, 'utf8'))).map(f => relative(ROOT, f))
  expect(raw).toEqual([])
})
