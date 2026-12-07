import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'

/**
 * #577: e2e specs waited 20 s for one network response after a tap; on a slow beta the
 * screen got there a moment later and the test still failed, in every unrelated PR.
 * Check what the screen shows instead. Files still waiting on a response are listed
 * with why; the list only shrinks.
 */
const STILL_WAITING: Record<string, string> = {
  'reminders.spec.ts': 'reads which settings request the screen sent; the request is the subject',
  'weather.spec.ts': 'waits for the mocked /api/forecast route, which never touches beta',
}

const dir = join(__dirname, '..', 'e2e')
const specs = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts'))

function waits(src: string): number {
  return src.split('\n').filter(line => !line.trim().startsWith('//') && !line.trim().startsWith('*') && line.includes('waitForResponse(')).length
}

describe('e2e checks the screen, not one network response (#577)', () => {
  it('no spec outside the list waits on a response', () => {
    const offenders = specs.filter(f => !(f in STILL_WAITING) && waits(readFileSync(join(dir, f), 'utf8')) > 0)
    expect(offenders).toEqual([])
  })

  it('the list only names files that still wait', () => {
    const done = Object.keys(STILL_WAITING).filter(f => !specs.includes(f) || waits(readFileSync(join(dir, f), 'utf8')) === 0)
    expect(done).toEqual([])
  })
})
