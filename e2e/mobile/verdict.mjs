// The job's result after the try and the environment retry (#424):
//   node e2e/mobile/verdict.mjs <android|ios> <first outcome>
// Reads the final outcome file and fails the job unless it passed, saying which kind of failure it was.
import { appendFileSync, readFileSync } from 'node:fs'

const [platform, first] = process.argv.slice(2)
let final = 'environment'
try { final = readFileSync(`test-results/mobile/outcome-${platform}.txt`, 'utf8').trim() || 'environment' } catch { /* the script never got far enough to write it */ }
const retried = first === 'environment'
const line = final === 'pass'
  ? `Passed${retried ? ' on the retry, after the first try never got going (environment)' : ''}.`
  : final === 'app'
    ? 'A pull-to-refresh check failed: the app, not the phone. See the table above and the screenshots artifact.'
    : `The ${platform === 'ios' ? 'simulator or Safari' : 'emulator or Chrome'} never got going${retried ? ', twice' : ''} (environment, not the app).`
console.log(line)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**Result:** ${line}\n`)
if (final !== 'pass') {
  console.log(`::error title=Pull-to-refresh (${platform})::${line}`)
  process.exit(1)
}
