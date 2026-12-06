import { execSync } from 'child_process'

// Dec 5 2026: #533 committed first-visit-report/ (a local run of the first-visit flow). Reports
// the browser checks write are output, not source: none may be tracked.
describe('browser check reports are never committed', () => {
  it('no tracked file lives in a *-report folder', () => {
    let files: string[] = []
    try {
      files = execSync('git ls-files', { encoding: 'utf8' }).split('\n')
    } catch {
      return // not a git checkout (an exported copy): nothing to check
    }
    expect(files.filter(f => /(^|\/)[\w.-]*-report\//.test(f))).toEqual([])
  })
})
