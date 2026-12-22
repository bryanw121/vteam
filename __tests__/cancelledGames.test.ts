import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative } from 'path'
import { CHAT_GAME_SELECT, EVENT_DETAIL_COLUMNS, EVENT_PREVIEW_COLUMNS } from '../constants/selects'

// Dec 21 2026: a club's page, its game count, "Games I host" and the history lists still showed games the
// host had called off: each list has to leave them out itself, since the row stays for whoever opens the
// link. Every read of `events` filters `cancelled_at`, or is here with the reason it doesn't.
const ROOT = join(__dirname, '..')
const REVIEWED: Record<string, string> = {
  'hooks/host/api.ts': 'the coordinates of a place from the last game hosted there; cancelled or not, the place is the same',
  'hooks/event/api.ts': 'one game by its link: the page says it was cancelled',
  'api/_lib/eventPreview.ts': 'the link preview of one game: it says Cancelled',
  'hooks/event/offline/api.ts': "one player's own games by id: the page says it was cancelled",
  'hooks/chat/room/api.ts': 'one game shared in a chat: its card says Cancelled',
  'hooks/useForecast.ts': 'coordinates of games already on screen',
  'hooks/host/useHostForm.ts': 'the one game being edited',
  'hooks/host/useHostContext.ts': "the host's past venues, not games",
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === 'node_modules' ? [] : sources(p)
    return /\.tsx?$/.test(name) ? [p] : []
  })
}

/** How many reads of `events` in `src` don't leave cancelled games out. */
export function unfilteredEventReads(src: string): number {
  let n = 0
  // A supabase chain, and the statement it belongs to; or a PostgREST path (`events?select=…`).
  for (const m of src.matchAll(/\.from\('events'\)\s*\.select\(/g)) {
    const end = src.slice(m.index!).search(/\n\s*\n|\n\}/)
    const chain = src.slice(m.index!, end < 0 ? undefined : m.index! + end)
    // A query built in steps (`let query = …; query = query.is(…)`) is filtered a few lines on, before it is sent.
    const built = src.slice(m.index!, m.index! + 1600).split(/\nexport /)[0]
    if (!/cancelled_at['"], null/.test(chain) && !/query = query\.is\('cancelled_at', null\)/.test(built)) n++
  }
  // Counting or listing someone's games through their roster rows.
  for (const m of src.matchAll(/events!inner\(/g)) {
    if (!/events\.cancelled_at/.test(src.slice(m.index!, m.index! + 400)) && !/from\('events'\)/.test(src.slice(Math.max(0, m.index! - 200), m.index!))) n++
  }
  for (const m of src.matchAll(/`events\?select=/g)) if (!/cancelled_at=is\.null/.test(src.slice(m.index!, m.index! + 300))) n++
  return n
}

const reads = ['app', 'components', 'contexts', 'hooks', 'lib', 'utils', 'api']
  .flatMap(d => sources(join(ROOT, d)))
  .map(f => ({ file: relative(ROOT, f), n: unfilteredEventReads(readFileSync(f, 'utf8')) }))
  .filter(r => r.n > 0)

it('finds a list that would show cancelled games', () => {
  expect(unfilteredEventReads("supabase.from('events').select('id').eq('club_id', c)\n")).toBe(1)
  expect(unfilteredEventReads("supabase.from('events').select('id').is('cancelled_at', null)\n")).toBe(0)
  expect(unfilteredEventReads("from('event_attendees').select('events!inner(event_date)').eq('user_id', u)")).toBe(1)
  expect(unfilteredEventReads('rest(`events?select=id&limit=1`)')).toBe(1)
})

it('every list of games leaves out cancelled ones, or is reviewed', () => {
  expect(reads.map(r => r.file).filter(f => !REVIEWED[f])).toEqual([])
})

it('the reviewed list names only files that still need it', () => {
  expect(Object.keys(REVIEWED).filter(f => !reads.some(r => r.file === f))).toEqual([])
})

// The game page checked `event.cancelled_at` in ten places and never read the column, so a cancelled game
// still offered Join.
it('what opens one game reads whether it was cancelled', () => {
  for (const columns of [EVENT_DETAIL_COLUMNS, EVENT_PREVIEW_COLUMNS, CHAT_GAME_SELECT]) expect(columns).toMatch(/\bcancelled_at\b/)
})
