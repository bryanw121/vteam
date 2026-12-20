// Did the iPhone simulator never open a link (#723)? Maestro opens one with `simctl openurl`, which on
// Dec 19 2026 gave up after 50 seconds ("Simulator device failed to open vteam://search. Operation timed
// out", run 50545065563) and ended the whole flow: 7 screens lost there, and very likely the red
// 02-guest-event-link of run 50545065753. No check had failed and the app hadn't crashed. Maestro's `optional` and `retry` don't
// catch it, so run.sh and shots.sh ask here, and run that flow or folder once more. Every other
// failure is never retried.
//
//   node e2e/mobile/link-stuck.mjs <the flow's output folder> <its console log>
//     prints the link and exits 0 when the flow ended inside an openLink step, else exits 1
//
// Pure functions, checked by link-stuck.check.mjs against the real logs.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** The link in Maestro's console output when the simulator refused it, or null. */
export function refusedLink(text) {
  return /Simulator device failed to open (\S+?)\.?\s*$/m.exec(text)?.[1] ?? null
}

/** The link whose step began and never ended, as the very last step of Maestro's own log, or null. */
export function unfinishedLink(log) {
  const last = log.split('\n').map(l => l.trimEnd()).filter(l => / (RUNNING|COMPLETED|FAILED|SKIPPED|WARNED)$/.test(l)).at(-1)
  return / Open ([a-z][\w+.-]*:\/\/\S*).* RUNNING$/.exec(last ?? '')?.[1] ?? null
}

/** The link a failed flow ended on, from its console output and Maestro's logs, or null when it failed some other way. */
export function stuckLink(text, logs) {
  return refusedLink(text) ?? logs.map(unfinishedLink).find(Boolean) ?? null
}

const maestroLogs = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? maestroLogs(join(dir, e.name)) : e.name === 'maestro.log' ? [join(dir, e.name)] : [])

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, log] = process.argv.slice(2)
  const read = p => readFileSync(p, 'utf8')
  const link = stuckLink(log && existsSync(log) ? read(log) : '', existsSync(dir) ? maestroLogs(dir).map(read) : [])
  if (link) console.log(link)
  process.exit(link ? 0 : 1)
}
