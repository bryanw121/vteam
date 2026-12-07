#!/usr/bin/env node
/**
 * Comments on open PRs that conflict with main (Dec 6 2026).
 *
 * GitHub runs no pull_request workflow on a PR it can't merge, and says nothing: #589 was opened
 * with a conflict and sat with no checks at all until someone looked. .github/workflows/pr-conflicts.yml
 * runs this when a PR is opened or updated and after every push to main. It comments once per
 * conflicting head (MARKER + the head SHA), so a PR that conflicts again later is told again.
 *
 * Needs GITHUB_TOKEN (pull-requests and issues: write) and GITHUB_REPOSITORY.
 */
import { pathToFileURL } from 'node:url'

export const MARKER = '<!-- vteam:pr-conflict -->'

/** Pure: comment on this PR now? Only when it conflicts and hasn't been told about this head. */
export function shouldComment(pr, comments) {
  if (pr.mergeable !== false) return false
  return !comments.some(c => c.body?.includes(MARKER) && c.body.includes(pr.head.sha))
}

export function commentBody(pr) {
  return `${MARKER}\nThis PR conflicts with \`main\`, so CI isn't running on it (GitHub runs no checks on a PR it can't merge). Merge \`main\` into the branch and push. <!-- ${pr.head.sha} -->`
}

async function gh(path, token, init = {}) {
  const r = await fetch(`https://api.github.com/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!r.ok) throw new Error(`GitHub ${r.status} for ${path}`)
  return r.status === 204 ? null : r.json()
}

/** GitHub works out `mergeable` in the background: ask a few times. */
async function withMergeable(repo, number, token) {
  for (let i = 0; i < 6; i++) {
    const pr = await gh(`repos/${repo}/pulls/${number}`, token)
    if (pr.mergeable !== null) return pr
    await new Promise(r => setTimeout(r, 5_000))
  }
  return null
}

async function main() {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo } = process.env
  if (!token || !repo) throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY are required')
  const open = await gh(`repos/${repo}/pulls?state=open&base=main&per_page=100`, token)
  for (const p of open) {
    const pr = await withMergeable(repo, p.number, token)
    if (!pr) { console.log(`#${p.number}: GitHub hasn't worked out whether it merges; skipped.`); continue }
    const comments = await gh(`repos/${repo}/issues/${p.number}/comments?per_page=100`, token)
    if (shouldComment(pr, comments)) {
      await gh(`repos/${repo}/issues/${p.number}/comments`, token, { method: 'POST', body: JSON.stringify({ body: commentBody(pr) }) })
      console.log(`#${p.number}: conflicts with main; commented.`)
    } else {
      console.log(`#${p.number}: ${pr.mergeable ? 'merges cleanly' : 'conflict already noted'}.`)
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(e => { console.error(e); process.exit(1) })
