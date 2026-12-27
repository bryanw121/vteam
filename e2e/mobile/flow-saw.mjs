// What the failed flow itself was reading (#723). The screen run.sh describes after a failure is read
// by a fresh Maestro, started after the flow gave up: in run 50330904101 (Dec 18 2026) it shows the
// game page the flow had looked for, in vain, for two and a half minutes. Maestro's iPhone driver reads the
// app it finds in front, or the Home Screen (SpringBoard) when it finds none, and says so in the
// simulator's log; it also saves the tree it read at each failed step. This prints both.
//
//   node e2e/mobile/flow-saw.mjs <flow's output folder> <simulator log of the driver>
//   node e2e/mobile/flow-saw.mjs steps <flow's output folder>
//
// Taps and swipes are in both lists (run 50527828694, Dec 19 2026: after a link opened Profile, a tap on
// Events left Profile showing, and the log couldn't say whether the tap reached the app). The driver says
// "Tapping x, y", which the filter missed; Maestro says where it tapped and whether the screen changed,
// which the steps left out. With them: a tap on the tab and "Nothing changed" is the app or a lost
// touch, a tap anywhere else is Maestro's aim, and "has changed" means the app moved and came back.
//
// Pure functions, checked by flow-saw.check.mjs.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const { describe } = createRequire(import.meta.url)('../ios/describe-screen.js')

const TELLING = /Detected running apps: .*|No foreground app found.*|\[Start\] View hierarchy snapshot for .*|Snapshot (?:failure|in pieces|piece).*|(?:App)?Error in handleRequest.*|Found button at frame: .*|Tapping .*|Long pressing .*|Error tapping.*|Swipe .*from .*|Permission alert went away.*/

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

const STEP = / (RUNNING|COMPLETED|FAILED|SKIPPED|WARNED)$|Exception|Retry|failed for retry command|Tapping|Tap aimed|Swiping|changed in the UI|did not stabilise/

/** Maestro's own log as its steps, with what each tap and swipe did. */
export function stepLines(log) {
  return log.split('\n').filter(line => STEP.test(line)).map(line => line.slice(0, 240))
}

/** Everything with an id or a name under a point of a saved screen, smallest first, with where it is. Things scrolled out of view or covered count too. */
export function allUnder(raw, x, y) {
  let root
  try { root = JSON.parse(raw.slice(raw.indexOf('{'))) } catch { return [] }
  const found = []
  const look = node => {
    const a = node?.attributes ?? {}
    const name = [a['resource-id'], a.accessibilityText, a.text].find(v => v?.trim())?.trim()
    const b = /^\[(-?[\d.]+),(-?[\d.]+)\]\[(-?[\d.]+),(-?[\d.]+)\]$/.exec(a.bounds ?? '')?.slice(1).map(Number)
    if (name && b && x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) {
      found.push({ name: name.replace(/\s+/g, ' ').slice(0, 80), area: (b[2] - b[0]) * (b[3] - b[1]), y: `y ${b[1]} to ${b[3]}` })
    }
    for (const child of node?.children ?? []) look(child)
  }
  look(root)
  return found.reverse().sort((a, b) => a.area - b.area)
}

/** The smallest thing with an id or a name under a point of a saved screen, or null. */
export const under = (raw, x, y) => allUnder(raw, x, y)[0]?.name ?? null

/** The driver's last tap, and what that point holds on the last saved screen; null when it tapped nothing. */
export function lastTap(log, raw) {
  const tap = [...log.matchAll(/(\d{2}:\d{2}:\d{2})\S* .*?\bTapping (-?[\d.]+), (-?[\d.]+)/g)].at(-1)
  if (!tap) return null
  const [, at, x, y] = tap
  const things = allUnder(raw, Number(x), Number(y)).slice(0, 8)
  // Two things in one place: the keyboard's suggestions bar over Publish took a tap (Dec 27 2026).
  const rest = things.length > 1 ? `\n- All there: ${things.map(t => `${t.name} (${t.y})`).join(', ')}` : ''
  return `- ${at} at ${x}, ${y}: ${things[0]?.name ?? 'nothing with a name'} (on the screen above)${rest}`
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

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === 'steps') {
  const dir = process.argv[3]
  const logs = (existsSync(dir) ? walk(dir) : []).filter(f => f.path.endsWith('/maestro.log'))
  console.log(logs.flatMap(f => stepLines(readFileSync(f.path, 'utf8'))).slice(-140).join('\n') || '(Maestro saved no log)')
} else if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, log] = process.argv.slice(2)
  const files = existsSync(dir) ? walk(dir) : []
  const tree = lastTree(files)
  const raw = tree ? readFileSync(tree, 'utf8') : ''
  const driver = log && existsSync(log) ? readFileSync(log, 'utf8') : ''
  console.log('#### The last screen the flow itself read')
  console.log(tree ? describe(raw).join('\n') : `- (Maestro saved no screen; files: ${files.map(f => f.path.slice(dir.length + 1)).slice(0, 40).join(', ') || 'none'})`)
  console.log('#### The last tap')
  console.log(lastTap(driver, raw) ?? '- (the driver logged no tap)')
  console.log('#### What the driver read and did, as it changed')
  const reads = driverReads(driver)
  console.log(reads.length ? reads.slice(-80).join('\n') : '- (nothing from the driver in the simulator log)')
}
