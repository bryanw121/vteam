import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

/**
 * #642: the game page, feed cards and chat cards each wrote the viewer's `event_attendees` row
 * and refreshed only their own cache, so a join on the game page left the chat card saying
 * "Join game". The viewer's own insert and delete live in `writeSelf` (hooks/event/api.ts;
 * `applySelf` in lib/attendance shows it everywhere). Host roster actions remove someone else (`target.userId`) and stay where they are.
 */
const ROOT = join(__dirname, '..')
const DIRS = ['app', 'components', 'hooks', 'lib', 'utils']
const OWNER = 'hooks/event/api.ts'

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

test('only writeSelf inserts or deletes the viewer\'s own attendance row', () => {
  const offenders: string[] = []
  for (const dir of DIRS) {
    for (const file of files(join(ROOT, dir))) {
      const rel = relative(ROOT, file)
      if (rel === OWNER) continue
      const src = readFileSync(file, 'utf8')
      for (const m of src.matchAll(/from\('event_attendees'\)([\s\S]{0,220})/g)) {
        const chain = m[1]
        if (/\.insert\(/.test(chain)) offenders.push(`${rel}: insert`)
        else if (/\.delete\(\)/.test(chain) && !/target\.userId/.test(chain)) offenders.push(`${rel}: delete`)
      }
    }
  }
  expect(offenders).toEqual([])
})
