// Did a flow that passed need its `retry` steps (#723)? Maestro prints a plain "[Passed]" either way.
// The iPhone nightly of Dec 20 2026 (50642710642) was green with 02-guest-event-link at 3 m 19 s, twice
// its usual time, and nothing said whether the flow had nearly failed the way it does on a red night.
// run.sh (iPhone and Android) asks here after every pass and says it on the run's page.
//
//   node e2e/mobile/retried.mjs <the flow's output folder>
//     prints the failed tries and exits 0 when there were any, or exits 2 when Maestro kept no log, else exits 1
//
// The words are Maestro 2.14.0's (Orchestra.retryCommand logs "Attempt N failed for retry command" with
// the exception on the next line). Pure functions, checked by retried.check.mjs.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** The tries of `retry` steps that failed: when, which try, and the check that failed. */
export function failedTries(log) {
  const lines = log.split('\n')
  return lines.flatMap((line, i) => {
    const attempt = /Attempt (\d+) failed for retry command/.exec(line)?.[1]
    if (!attempt) return []
    const why = /^[\w.$]+(?:Exception|Failure|Error|NotFound)\w*: (.+)$/.exec(lines[i + 1]?.trim() ?? '')?.[1]
    return [{ at: /\d{2}:\d{2}:\d{2}/.exec(line)?.[0] ?? '?', attempt: Number(attempt), why: why?.slice(0, 160) ?? 'no reason logged' }]
  })
}

/** One line for the run's page, or null when every step worked at once. */
export function retriedLine(tries) {
  if (!tries.length) return null
  return `${tries.length} failed ${tries.length === 1 ? 'try' : 'tries'} inside it (${tries.map(t => `${t.at} ${t.why}`).join('; ')})`
}

const maestroLogs = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? maestroLogs(join(dir, e.name)) : e.name === 'maestro.log' ? [join(dir, e.name)] : [])

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2]
  const logs = existsSync(dir) ? maestroLogs(dir) : []
  if (!logs.length) process.exit(2)
  const line = retriedLine(logs.flatMap(p => failedTries(readFileSync(p, 'utf8'))))
  if (line) console.log(line)
  process.exit(line ? 0 : 1)
}
