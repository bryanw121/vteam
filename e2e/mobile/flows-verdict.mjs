// The Maestro jobs' result (iPhone and Android) after the first try and the environment retry (#723):
//   FIRST=failure FIRST_KIND=environment RETRY=failure RETRY_KIND=crash DETAIL=... node e2e/mobile/flows-verdict.mjs iPhone
// A crash is named first, on either try, and is never called the environment.
import { appendFileSync } from 'node:fs'

/** { ok, title, line }. Kinds: `crash`, `flows`, `environment`. */
export function flowsVerdict(platform, { first, firstKind, retry, retryKind, detail }) {
  if (first === 'success') return { ok: true, title: platform, line: 'All flows passed.' }
  if (firstKind === 'crash' || retryKind === 'crash') return { ok: false, title: `${platform}: the app crashed`, line: `CRASH on ${platform}: ${detail || 'the app crashed'}. Not the environment: look at it before the next build.` }
  if (firstKind === 'environment' && retry === 'success') return { ok: true, title: platform, line: `${detail || 'The first device never got going'} (environment); the retry passed.` }
  if (firstKind === 'environment' && (retryKind === 'environment' || !retryKind)) return { ok: false, title: `${platform}: environment`, line: detail ? `${detail}, with no crash found (environment).` : `The ${platform} device never reached Events, twice, with no crash found (environment).` }
  return { ok: false, title: `${platform}: a flow failed`, line: `${detail || 'A flow failed'}. The job summary shows the screen it failed on.` }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { FIRST, FIRST_KIND, RETRY, RETRY_KIND, DETAIL } = process.env
  const v = flowsVerdict(process.argv[2] ?? 'Phone', { first: FIRST, firstKind: FIRST_KIND, retry: RETRY, retryKind: RETRY_KIND, detail: DETAIL })
  console.log(v.ok ? v.line : `::error title=${v.title}::${v.line}`)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**Result:** ${v.line}\n`)
  process.exit(v.ok ? 0 : 1)
}
