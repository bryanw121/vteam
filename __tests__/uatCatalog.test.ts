/**
 * The UAT catalog (docs/uat/cases.yaml) stays complete and true:
 * - every screen in app/ is the `route` of at least one case, so a new screen can't ship
 *   without someone deciding how it is accepted;
 * - every `auto` reference names a file that exists, so a renamed test or workflow
 *   doesn't leave a case claiming coverage it no longer has;
 * - every browser flow a case names runs in a workflow (Dec 21 2026: the scorekeeper and cold-open
 *   flows were cited as proof and ran nowhere);
 * - ids are unique and well formed, platforms and priorities are known values,
 *   and `manual` only lists platforms the case runs on.
 */
import fs from 'fs'
import path from 'path'
import yaml from 'js-yaml'

type Case = {
  id: string
  title: string
  persona: string
  platforms: string[]
  priority: string
  steps: string[]
  expect: string[]
  auto: string[]
  route?: string
  manual?: string[]
  retired?: string
}

const ROOT = path.join(__dirname, '..')
const doc = yaml.load(fs.readFileSync(path.join(ROOT, 'docs/uat/cases.yaml'), 'utf8')) as { cases: Case[] }
const cases = doc.cases.filter(c => !c.retired)

const PLATFORMS = ['ios', 'android', 'mweb', 'dweb']
const PRIORITIES = ['P0', 'P1', 'P2']
const PERSONAS = ['guest', 'player', 'host', 'owner', 'organizer', 'admin', 'scorekeeper']
const LAYER_DIRS: Record<string, string> = {
  jest: '__tests__',
  e2e: 'e2e',
  rls: 'e2e',
  int: 'e2e/integration',
  pgtap: 'supabase/tests',
  maestro: 'e2e/android/flows',
  ios: 'e2e/ios',
  shots: 'scripts/shots',
  workflow: '.github/workflows',
}

/** app/(app)/(tabs)/settings/metrics/[id].tsx → /settings/metrics/[id] */
export function routeOf(file: string): string | null {
  const base = path.basename(file)
  if (base.startsWith('_') || base.startsWith('+')) return null
  const parts = file
    .replace(/\.(web\.)?tsx$/, '')
    .split('/')
    .filter(p => !(p.startsWith('(') && p.endsWith(')')))
  if (parts[parts.length - 1] === 'index') parts.pop()
  return '/' + parts.join('/')
}

function appScreens(dir = path.join(ROOT, 'app'), rel = ''): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const r = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) return appScreens(path.join(dir, e.name), r)
    if (!/\.tsx$/.test(e.name) || /\.web\.tsx$/.test(e.name)) return []
    const route = routeOf(r)
    return route ? [route] : []
  })
}

describe('UAT catalog', () => {
  it('has unique, well-formed ids', () => {
    const ids = doc.cases.map(c => c.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
    for (const id of ids) expect(id).toMatch(/^[A-Z]+-\d{2}$/)
  })

  it('uses known personas, platforms and priorities', () => {
    for (const c of cases) {
      expect({ id: c.id, ok: PERSONAS.includes(c.persona) }).toEqual({ id: c.id, ok: true })
      expect({ id: c.id, ok: PRIORITIES.includes(c.priority) }).toEqual({ id: c.id, ok: true })
      expect({ id: c.id, bad: c.platforms.filter(p => !PLATFORMS.includes(p)) }).toEqual({ id: c.id, bad: [] })
      expect({ id: c.id, bad: (c.manual ?? []).filter(p => !c.platforms.includes(p)) }).toEqual({ id: c.id, bad: [] })
      expect(c.steps.length).toBeGreaterThan(0)
      expect(c.expect.length).toBeGreaterThan(0)
    }
  })

  it('every case is covered by automation, a manual walk, or both', () => {
    const uncovered = cases.filter(c => c.auto.length === 0 && !(c.manual ?? []).length).map(c => c.id)
    expect(uncovered).toEqual([])
  })

  it('every `auto` reference exists', () => {
    const missing: string[] = []
    for (const c of cases) {
      for (const ref of c.auto) {
        const [layer, file] = ref.split(':')
        const dir = LAYER_DIRS[layer]
        if (!dir || !file || !fs.existsSync(path.join(ROOT, dir, file))) missing.push(`${c.id} ${ref}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('every browser flow named as proof runs in a workflow', () => {
    const dir = path.join(ROOT, '.github/workflows')
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    // Commented-out lines don't run; `npm run a11y` runs what its script says.
    const runs = fs.readdirSync(dir).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
      .split('\n').filter(l => !l.trim().startsWith('#')).join('\n')
      .replace(/npm run ([\w:-]+)/g, (all, name: string) => `${all} ${pkg.scripts[name] ?? ''}`)
    const idle = cases.flatMap(c => c.auto.filter(r => r.startsWith('shots:') && !runs.includes(`scripts/shots/${r.slice(6)}`)).map(r => `${c.id} ${r}`))
    expect(idle).toEqual([])
  })

  it('every screen in app/ has a case', () => {
    const covered = new Set(cases.map(c => c.route).filter(Boolean))
    expect(appScreens().filter(r => !covered.has(r)).sort()).toEqual([])
  })

  it('every case route is a real screen', () => {
    const screens = new Set(appScreens())
    expect(cases.filter(c => c.route && !screens.has(c.route)).map(c => `${c.id} ${c.route}`)).toEqual([])
  })
})
