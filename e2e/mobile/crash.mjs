// Did the app itself crash (#723)? On Dec 14 2026 Maestro logged "App crashed (SIGABRT)" on the iPhone
// run and the workflow filed it as "environment, the app never reached Events": build 23, which closed
// on open, reached a player's phone 13 hours later. A crash is never the environment.
//
//   node e2e/mobile/crash.mjs <log or .ips file> ...   prints one line and exits 0 when one shows a crash, else exits 1
//
// Pure functions, checked by crash.check.mjs against the real log lines.
import { existsSync, readFileSync } from 'node:fs'

export const APP_ID = 'com.vteamvolleyball.app'

/** The crash a Maestro or logcat log shows, in a few words, or null. */
export function crashInLog(text) {
  const maestro = /App crashed(?: \(([A-Z0-9_]+)\))?/.exec(text)
  if (maestro) return `the app crashed${maestro[1] ? ` (${maestro[1]})` : ''}`
  // logcat, Java or JS: "FATAL EXCEPTION: main" / "Process: com.vteamvolleyball.app, PID: 1" / "the exception"
  const java = new RegExp(`FATAL EXCEPTION[^\\n]*\\n[^\\n]*Process: ${APP_ID.replaceAll('.', '\\.')}\\b[^\\n]*\\n([^\\n]*)`).exec(text)
  if (java) return `the app crashed: ${java[1].replace(/^.*?AndroidRuntime\s*:\s*/, '').trim().slice(0, 160)}`
  // logcat, native: "Fatal signal 6 (SIGABRT), code -1 ... in tid 1 (mqt_js), pid 1 (leyball.app)"
  const native = /Fatal signal \d+ \((SIG\w+)\)[^\n]*pid \d+ \(([^)]*)\)/.exec(text)
  if (native && APP_ID.endsWith(native[2].replace(/^\.+/, '')) && native[2].length > 4) return `the app crashed (${native[1]})`
  return null
}

/** An iOS crash report (.ips: a JSON header line, then the JSON report), in a few words, or null when it isn't ours. */
export function crashInReport(ips) {
  const nl = ips.indexOf('\n')
  if (nl < 0) return null
  let head, body
  try { head = JSON.parse(ips.slice(0, nl)); body = JSON.parse(ips.slice(nl + 1)) } catch { return null }
  if (head.bundleID !== APP_ID) return null
  const signal = body.exception?.signal ?? body.exception?.type ?? 'unknown'
  const why = Object.values(body.asi ?? {}).flat().find(s => typeof s === 'string')
  const top = (body.lastExceptionBacktrace ?? []).map(f => f.symbol).find(s => s && !/^(__exceptionPreprocess|objc_exception_throw)$/.test(s))
  return `the app crashed (${signal})${why ? `: ${why.split('\n')[0].slice(0, 160)}` : top ? ` in ${top.slice(0, 120)}` : ''}`
}

/** The most telling crash among these texts: a report says why, a log only that it happened. */
export function findCrash(files) {
  const reports = files.filter(f => f.name.endsWith('.ips')).map(f => crashInReport(f.text)).filter(Boolean)
  return reports[0] ?? files.map(f => crashInLog(f.text)).find(Boolean) ?? null
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const crash = findCrash(process.argv.slice(2).filter(f => existsSync(f)).map(name => ({ name, text: readFileSync(name, 'utf8') })))
  if (crash) console.log(crash)
  process.exit(crash ? 0 : 1)
}
