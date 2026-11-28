// Ends a real-phone run (#424): prints `OUTCOME <kind>`, writes it to
// test-results/mobile/outcome-<platform>.txt for the workflow's retry step, adds a
// table to the job summary, and exits 0 (pass), 1 (app) or 3 (environment).
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { summaryMarkdown } from './outcome.mjs'

export const OUT = 'test-results/mobile'
mkdirSync(OUT, { recursive: true })

export function createReport(platform) {
  const checks = []
  const notes = []
  return {
    checks,
    notes,
    check(ok, what) { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); checks.push({ ok, what }) },
    note(line) { console.log(line); notes.push(line) },
    finish(outcome) {
      console.log(`OUTCOME ${outcome}`)
      writeFileSync(`${OUT}/outcome-${platform}.txt`, `${outcome}\n`)
      const md = summaryMarkdown(platform === 'ios' ? 'Mobile Safari (iOS)' : 'Chrome (Android)', outcome, checks, notes)
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n')
      process.exit(outcome === 'pass' ? 0 : outcome === 'app' ? 1 : 3)
    },
  }
}
