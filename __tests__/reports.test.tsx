import fs from 'fs'
import path from 'path'
import { reportDueLabel } from '../utils/reports'

// The sheet itself (what it sends, blocking, failures) is pinned in sheetData.test.tsx.

describe('reportDueLabel', () => {
  const created = '2026-11-12T00:00:00Z'
  it('counts down to the 24 h review target, then up', () => {
    expect(reportDueLabel(created, new Date('2026-11-12T04:00:00Z'))).toBe('due in 20 h')
    expect(reportDueLabel(created, new Date('2026-11-13T00:10:00Z'))).toBe('due now')
    expect(reportDueLabel(created, new Date('2026-11-13T03:00:00Z'))).toBe('3 h overdue')
  })
})

describe('no fake reports', () => {
  it('no screen says someone was reported without writing a report', () => {
    for (const f of ['app/(app)/profile/[id].tsx', 'app/(app)/chat/[id].tsx']) {
      const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
      expect(src).not.toMatch(/has been reported to vteam|submitStubDmReport/)
    }
  })
})
