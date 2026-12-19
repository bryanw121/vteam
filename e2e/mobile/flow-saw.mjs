// What the failed flow itself was reading (#723). The screen run.sh describes after a failure is read
// by a fresh Maestro, started after the flow gave up: in run 50330904101 (Dec 18 2026) it shows the
// game page the flow had looked for, in vain, for two and a half minutes. Maestro's iPhone driver reads the
// app it finds in front, or the Home Screen (SpringBoard) when it finds none, and says so in the
// simulator's log; it also saves the tree it read at each failed step. This prints both.
//
//   node e2e/mobile/flow-saw.mjs <flow's output folder> <simulator log of the driver>
//
// Pure functions, checked by flow-saw.check.mjs.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const { describe } = createRequire(import.meta.url)('../ios/describe-screen.js')

const TELLING = /Detected running apps: .*|No foreground app found.*|\[Start\] View hierarchy snapshot for .*|Snapshot (?:failure|in pieces|piece).*|(?:App)?Error in handleRequest.*|Found button at frame: .*|Tapping at coordinates: .*|Permission alert went away.*/

/** The driver's log as one line per change: when it began, what it read, and how many reads in a row. */
export function driverReads(log) {
  const out = []
  for (const line of log.split('\n')) {
    const what = TELLING.exec(line)?.[0].trim().replace(/0x[0-9a-f]+/g, '0x…').slice(0, 200)
    const at = /\d{2}:\d{2}:\d{2}/.exec(line)?.[0]
    if (!what || !at) continue
    // The reads of one look at the screen alternate (apps, then snapshot): count a line among the last three.
    const same = out.slice(-3).find(r => r.what === what)
    if (same) { same.times += 1; same.last = at } else out.push({ at, last: at, what, times: 1 })
  }
  return out.map(r => `- ${r.at}${r.times > 1 ? ` to ${r.last} (${r.times} times)` : ''}: ${r.what}`)
}

/** The newest screen tree Maestro saved under a flow's folder (`screen-hierarchy/*.json`), or null. */
export function lastTree(files) {
  return files.filter(f => /screen-hierarchy[^/]*\/[^/]+\.json$/.test(f.path)).sort((a, b) => b.mtime - a.mtime)[0]?.path ?? null
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const path = join(dir, e.name)
    return e.isDirectory() ? walk(path) : [{ path, mtime: statSync(path).mtimeMs }]
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, log] = process.argv.slice(2)
  const files = existsSync(dir) ? walk(dir) : []
  const tree = lastTree(files)
  console.log('#### The last screen the flow itself read')
  console.log(tree ? describe(readFileSync(tree, 'utf8')).join('\n') : `- (Maestro saved no screen; files: ${files.map(f => f.path.slice(dir.length + 1)).slice(0, 40).join(', ') || 'none'})`)
  console.log('#### What the driver read, as it changed')
  const reads = driverReads(log && existsSync(log) ? readFileSync(log, 'utf8') : '')
  console.log(reads.length ? reads.slice(-80).join('\n') : '- (nothing from the driver in the simulator log)')
}
